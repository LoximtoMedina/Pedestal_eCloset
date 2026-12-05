/* ==========================================================================
   1. DEPENDENCIAS
   ========================================================================== */
import { SimpleGrid, Skeleton, Stack } from '@mantine/core';
import './pageSkeleton.css';

/* ==========================================================================
   2. TIPOS
   ========================================================================== */
export type PageSkeletonVariant = 'grid' | 'detail' | 'list' | 'form';

interface PageSkeletonProps {
  variant?: PageSkeletonVariant;
}

/* ==========================================================================
   3. BLOQUES REUTILIZABLES DEL ESQUELETO
   ========================================================================== */

// bloque de texto genérico
function LineSkeleton({ width = '100%' }: { width?: string | number }) {
  return <Skeleton height={13} width={width} radius="sm" />;
}

// tarjeta de producto o prenda
function CardSkeleton() {
  return (
    <Stack gap="xs">
      <Skeleton height={220} radius="md" />
      <LineSkeleton width="85%" />
      <LineSkeleton width="45%" />
    </Stack>
  );
}

// fila de listado (pedidos, carrito)
function RowSkeleton() {
  return (
    <Stack gap="sm" className="pageSkeleton__row">
      <Skeleton height={64} width={64} radius="sm" />
      <Stack gap={8} style={{ flex: 1 }}>
        <LineSkeleton width="55%" />
        <LineSkeleton width="30%" />
      </Stack>
      <Skeleton height={28} width={80} radius="sm" />
    </Stack>
  );
}

/* ==========================================================================
   4. COMPONENTE PRINCIPAL
   ========================================================================== */
function PageSkeleton({ variant = 'grid' }: PageSkeletonProps) {
  return (
    <main className="pageSkeleton" aria-busy="true" aria-label="Cargando contenido">
      <LineSkeleton width={170} />
      <LineSkeleton width={320} />
      <Skeleton height={38} width="40%" radius="sm" mb="xl" />

      {variant === 'grid' && (
        <SimpleGrid cols={{ base: 2, md: 4 }} spacing="md">
          {Array.from({ length: 8 }, (_, index) => (
            <CardSkeleton key={index} />
          ))}
        </SimpleGrid>
      )}

      {variant === 'detail' && (
        <div className="pageSkeleton__detail">
          <Skeleton height={460} radius="md" />
          <Stack gap="sm">
            <Skeleton height={28} width="70%" radius="sm" />
            <LineSkeleton width="35%" />
            <LineSkeleton />
            <LineSkeleton />
            <LineSkeleton width="60%" />
            <Skeleton height={48} radius="sm" mt="md" />
            <Skeleton height={48} radius="sm" />
          </Stack>
        </div>
      )}

      {variant === 'list' && (
        <Stack gap="md">
          {Array.from({ length: 4 }, (_, index) => (
            <RowSkeleton key={index} />
          ))}
        </Stack>
      )}

      {variant === 'form' && (
        <div className="pageSkeleton__form">
          <Stack gap="sm">
            <Skeleton height={140} radius="md" />
            <Skeleton height={140} radius="md" />
            <Skeleton height={140} radius="md" />
          </Stack>
          <Stack gap="sm">
            <Skeleton height={220} radius="md" />
            <Skeleton height={48} radius="sm" />
          </Stack>
        </div>
      )}
    </main>
  );
}

export default PageSkeleton;
