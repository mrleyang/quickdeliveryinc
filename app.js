const express = require('express');
const session = require('express-session');
const path = require('path');
const bcrypt = require('bcryptjs');

const {
  initDatabase,
  seedDatabase,
  createUser,
  getUserByEmail,
  createShipment,
  getShipmentsForUser,
  getAllShipments,
  updateShipmentStatus,
  getShipmentByTracking,
  getUserById,
} = require('./data/database');

const app = express();
const PORT = process.env.PORT || 3000;

const formatDate = (value) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
};

const statusLabels = {
  'En préparation': 'Preparing',
  'Expédié': 'Shipped',
  'En transit': 'In transit',
  'Livré': 'Delivered',
  'Retardé': 'Delayed',
};

const requireAuth = (req, res, next) => {
  if (!req.session.user) {
    return res.redirect('/login?error=Please sign in to continue');
  }
  next();
};

const requireAdmin = (req, res, next) => {
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.redirect('/login?error=Administrator access only');
  }
  next();
};

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(
  session({
    secret: 'quickdeveleryinc-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 8 },
  })
);

app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.formatDate = formatDate;
  res.locals.statusLabel = (status) => statusLabels[status] || status || 'Unknown';
  next();
});

app.get('/', (req, res) => {
  const stats = [
    { label: 'Deliveries completed', value: '2.4M+' },
    { label: 'Countries served', value: '220' },
    { label: 'Average delivery', value: '< 48h' },
  ];
  const testimonials = [
    {
      name: 'Sophie Martin',
      role: 'Shop owner',
      quote: 'My packages always arrive on time, and real-time tracking lets me keep my customers informed every step of the way.',
      rating: 5,
    },
    {
      name: 'Thomas Leroy',
      role: 'E-commerce manager',
      quote: 'QuickDeveleryInc has simplified our entire logistics operation. The platform is clear and fast, and our team saves a lot of time.',
      rating: 5,
    },
    {
      name: 'Camille Dubois',
      role: 'Individual customer',
      quote: 'Fast delivery, a professional courier, and accurate updates. The service exceeded my expectations.',
      rating: 5,
    },
  ];

  res.render('index', {
    title: 'QuickDeveleryInc | Fast, reliable delivery',
    stats,
    testimonials,
  });
});

app.get('/register', (req, res) => {
  res.render('register', { title: 'Create an account', error: req.query.error || '' });
});

app.post('/register', asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.redirect('/register?error=All fields are required');
  }

  if (password.length < 6) {
    return res.redirect('/register?error=Password must be at least 6 characters');
  }

  const existingUser = await getUserByEmail(email.trim().toLowerCase());
  if (existingUser) {
    return res.redirect('/register?error=An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createUser({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash,
    role: 'user',
  });

  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  res.redirect('/dashboard');
}));

app.get('/login', (req, res) => {
  res.render('login', { title: 'Sign in', error: req.query.error || '' });
});

app.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.redirect('/login?error=Email and password are required');
  }

  const user = await getUserByEmail(email.trim().toLowerCase());
  if (!user) {
    return res.redirect('/login?error=Incorrect email or password');
  }

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) {
    return res.redirect('/login?error=Incorrect email or password');
  }

  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };

  if (user.role === 'admin') {
    return res.redirect('/admin');
  }

  res.redirect('/dashboard');
}));

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

app.get('/dashboard', requireAuth, asyncHandler(async (req, res) => {
  const shipments = await getShipmentsForUser(req.session.user.id);
  const currentUser = await getUserById(req.session.user.id);

  res.render('dashboard', {
    title: 'Customer dashboard',
    user: currentUser,
    shipments,
  });
}));

app.post('/shipments/create', requireAuth, asyncHandler(async (req, res) => {
  const { senderName, recipientName, origin, destination, packageType, weightKg } = req.body;

  if (!senderName || !recipientName || !origin || !destination || !packageType || !weightKg) {
    return res.redirect('/dashboard?error=Please complete every shipment field');
  }

  const trackingNumber = `EP${Date.now().toString().slice(-8)}`;

  await createShipment({
    trackingNumber,
    senderName: senderName.trim(),
    recipientName: recipientName.trim(),
    origin: origin.trim(),
    destination: destination.trim(),
    packageType: packageType.trim(),
    weightKg: Number(weightKg),
    userId: req.session.user.id,
  });

  res.redirect('/dashboard?success=Your shipment has been created');
}));

app.get('/admin', requireAdmin, asyncHandler(async (req, res) => {
  const shipments = await getAllShipments();
  res.render('admin', {
    title: 'Administrator dashboard',
    shipments,
    success: req.query.success || '',
    error: req.query.error || '',
  });
}));

app.post('/admin/users', requireAdmin, asyncHandler(async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const normalizedEmail = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!name || !normalizedEmail || !password) {
    return res.redirect('/admin?error=' + encodeURIComponent('All fields are required'));
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.redirect('/admin?error=' + encodeURIComponent('Enter a valid email address'));
  }

  if (password.length < 8) {
    return res.redirect('/admin?error=' + encodeURIComponent('Admin passwords must be at least 8 characters'));
  }

  if (await getUserByEmail(normalizedEmail)) {
    return res.redirect('/admin?error=' + encodeURIComponent('An account with this email already exists'));
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await createUser({
    name,
    email: normalizedEmail,
    passwordHash,
    role: 'admin',
  });

  res.redirect('/admin?success=' + encodeURIComponent('Administrator account created'));
}));

app.post('/admin/status/:id', requireAdmin, asyncHandler(async (req, res) => {
  const shipmentId = Number(req.params.id);
  const { status } = req.body;

  if (!status) {
    return res.redirect('/admin?error=Invalid status');
  }

  await updateShipmentStatus(shipmentId, status);
  res.redirect('/admin?success=Status updated');
}));

app.get('/track', asyncHandler(async (req, res) => {
  const trackingNumber = (req.query.q || '').trim().toUpperCase();

  if (!trackingNumber) {
    return res.redirect('/');
  }

  const shipment = await getShipmentByTracking(trackingNumber);

  res.render('track', {
    title: 'Shipment tracking',
    trackingNumber,
    shipment,
  });
}));

app.get('/health', (req, res) => {
  res.json({ ok: true, message: 'QuickDeveleryInc API is running' });
});

app.use((req, res) => {
  res.status(404).render('404', { title: 'Page not found' });
});

app.use((error, req, res, next) => {
  console.error('Request failed:', error);
  if (res.headersSent) {
    return next(error);
  }
  res.status(500).send('An unexpected error occurred. Please try again later.');
});

async function startServer() {
  await initDatabase();
  await seedDatabase();

  app.listen(PORT, () => {
    console.log(`QuickDeveleryInc running at http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Unable to initialize the application database:', error);
  process.exitCode = 1;
});
