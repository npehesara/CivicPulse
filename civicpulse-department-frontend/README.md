# CivicPulse Department Portal

React + TypeScript + Vite frontend for CivicPulse Department Officials.

## Requirements
- Node.js compatible with Vite 8
- npm
- Git

## Setup

Clone the repository and select this branch:

    git clone -b feature/department-dashboard-frontend https://github.com/npehesara/CivicPulse.git

Navigate to:

    civicpulse-backend/civicpulse-backend/civicpulse-department-frontend

Install dependencies:

    npm install

Create a .env.local file in this folder containing:

    VITE_API_BASE_URL=https://civicpulse-backend-cezi.onrender.com

Start the development server:

    npm run dev

Open http://localhost:5174

## Available Commands

- npm run dev - Start development server
- npm run build - Build production frontend
- npm run lint - Run Oxlint
- npm run preview - Preview production build

## Authentication

- Login: Department Name + Password
- OAuth client: civicpulse-department-web-client
- Authentication: OAuth 2.1 Authorization Code + PKCE
- Backend: Spring Boot
- Required role: OFFICIAL

Department accounts are created and managed by administrators.

## Important

- Never commit .env.local or credentials.
- Do not commit node_modules or dist.
- Work on your assigned feature branch.
- Do not push directly to develop.
