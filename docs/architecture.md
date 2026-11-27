# Arquitectura
Next.js App Router entrega el sitio público y los formularios de gestión. Los Server Components llaman a readResource. Los clientes interactivos envían mutaciones HTTP a /api/v1. La sesión SSR se valida con Supabase Auth. PostgreSQL conserva los datos competitivos y las revisiones. El club activo sale de CLUB_SLUG.
El servicio de persistencia compone los motores independientes con transacciones Prisma. Se bloquea la fila del club en mutaciones competitivas para serializar generación y confirmaciones. Las estadísticas se calculan desde partidas confirmadas. La publicación de metadatos de cambio en Supabase Realtime permite refrescar la página desde el servidor. Storage almacena fotos públicas.

La base de componentes reutiliza Radix UI y el patrón manual de Button de Shadcn/UI con los tokens del club. [Button en Shadcn/UI](https://ui.shadcn.com/docs/components/button)
