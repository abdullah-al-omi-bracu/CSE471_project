# LexGuard

AI-powered business legal and compliance platform (CSE471, Group 06).
Stack: Node.js, Express, EJS (MVC), MySQL, TailwindCSS.

## Run it on your laptop

```
git clone https://github.com/<your-account>/CSE471_project.git
cd CSE471_project
git checkout develop
npm install
cp .env.example .env          # then fill in DB_PASSWORD and SESSION_SECRET
mysql -u root -p -e "CREATE DATABASE lexguard"
mysql -u root -p lexguard < database/schema.sql
npm run css:build             # builds public/css/output.css (use `npm run css` to watch)
npm run dev
```

Open http://localhost:3000

Create the first admin (needed for the Sprint 2 approval panel):

```
npm run create-admin -- "Admin Name" admin@example.com StrongPassword123
```

## MVC rules

- Controllers handle requests and call models and services.
- Models are the only place with SQL.
- Services are the only place that call an external API.
- Views contain no business logic.

## Branches

`main` (always works) <- `develop` (team working branch) <- `feature/sN-name` (one per feature).
Never push directly to `main` or `develop`; open a pull request.
