# Novel Reader

Novel Reader is a lightweight, full-stack web novel reading application built as a pnpm monorepo. It pairs a modern single-page reader interface with an edge-ready API, SQL database, and object storage to deliver fast chapter loading, library management, and seamless cross-device reading progress.

## Folder Layout

```text
├── apps/
│   ├── web/        # Frontend client (React Router v7, Vite, Tailwind CSS)
│   └── api/        # Backend service (Worker runtime, D1 SQL, R2 storage)
└── packages/
    └── shared/     # Shared types, schemas, and utilities


Local Development

# Install dependencies
pnpm install

# Start the web frontend
pnpm dev:us

# Start the backend API
pnpm dev:api

# Run the test suite
pnpm test