# GraphQL Profile

A simple profile page that shows your Reboot01 school data, using the platform's GraphQL API.

**Live site:** https://manaf-10.github.io/graphql/

## Features

- Log in with username or email and password
- User details, total XP, audit ratio and projects passed
- Four SVG graphs:
  - XP over time
  - XP by project (top 10)
  - Audits done vs received
  - Project results (pass / fail)
- Log out

## Built with

- HTML, CSS and JavaScript (no libraries)
- GraphQL
- JWT authentication
- SVG
- GitHub Pages

## Run locally

Clone the repo and open `index.html` in your browser. You need a Reboot01 account to log in.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Login and profile pages |
| `style.css` | Dark theme and layout |
| `app.js` | Login, GraphQL queries and graphs |
