# QuickDeveleryInc

Application web de type service de livraison inspirée de FedEx.

## Fonctionnalités

- Inscription utilisateur
- Connexion utilisateur et administrateur
- Dashboard client avec création d’expéditions
- Dashboard admin avec gestion des statuts
- Suivi de colis par numéro de suivi
- PostgreSQL persistant sur Render
- SQLite pour le développement local

## Comptes de démonstration

- Client : client@fedexclone.test / client123
- Admin : admin@fedexclone.test / admin123

## Démarrage local

```bash
npm install
npm start
```

Puis ouvrez http://localhost:3000

Sans variable `DATABASE_URL`, l'application utilise SQLite dans `data/app.db`.

## Base de données persistante sur Render

SQLite stockée sur le disque de l'application Render peut être effacée lors d'un redémarrage ou d'un nouveau déploiement. Pour conserver les comptes et les expéditions :

1. Créez une base **PostgreSQL** dans Render et choisissez une offre dont la politique garantit la conservation des données.
2. Dans les paramètres du service web, ajoutez `DATABASE_URL` avec l'URL de connexion interne fournie par cette base PostgreSQL.
3. Redéployez le service. Au démarrage, l'application crée automatiquement ses tables et les comptes de démonstration. Les données suivantes seront enregistrées dans PostgreSQL.
4. Si vous utilisez une URL PostgreSQL externe qui exige TLS, ajoutez aussi `PGSSL=true`. L'URL interne Render n'en a généralement pas besoin.

Ne publiez pas l'URL `DATABASE_URL` : elle contient les identifiants de la base. Les données déjà présentes dans l'ancienne base SQLite ne sont pas transférées automatiquement ; exportez-les avant le changement si vous souhaitez les conserver.
