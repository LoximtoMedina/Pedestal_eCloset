import { Carousel } from '@mantine/carousel';
import { Badge, Button, Paper, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import { useViewportType } from '../../hooks/useViewportType';
import type { ShopOffer } from '../../services/shopService';
import { shopImageUrl } from '../../utils/shopProduct';
import { formatPrice } from '../../utils/formatoPrecio';
import './carousel.css';

// Foto de respaldo cuando la prenda todavía no tiene imagen publicada.
const fallbackOfferImage =
  'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=800&q=80';

interface OfferSlideProps {
  offer: ShopOffer;
}

// Tarjeta de una prenda en oferta con su precio anterior y el rebajado.
function OfferSlide({ offer }: OfferSlideProps) {
  return (
    <Paper
      shadow="md"
      p="xl"
      radius="md"
      style={{ backgroundImage: `url(${shopImageUrl(offer.imageUrl) ?? fallbackOfferImage})` }}
      className="pedestalCarouselCard"
    >
      <div className="pedestalCarouselCardOverlay" />

      <div className="pedestalCarouselCardContent">
        <Badge color="red" variant="filled" size="sm" mb={4}>
          -{Math.round(offer.percentage)}%
        </Badge>
        <Text className="pedestalCarouselCategory" size="xs">
          {offer.clotheType}
        </Text>
        <Title order={3} className="pedestalCarouselTitle">
          {offer.name}
        </Title>
        <Text size="sm" td="line-through" opacity={0.7}>
          {formatPrice(offer.price)}
        </Text>
        <Text size="lg" fw={700}>
          {formatPrice(offer.finalPrice)}
        </Text>
      </div>

      <Button
        component={Link}
        to={`/shop/catalog/product-detail/${offer.id}`}
        variant="white"
        color="dark"
        className="pedestalCarouselBtn"
      >
        Revisar producto
      </Button>
    </Paper>
  );
}

// El carrusel de la portada se alimenta con las prendas en oferta de la tienda virtual.
function carousel({ offers = [] }: { offers?: ShopOffer[] }) {
  const viewport = useViewportType();
  const isMobile = viewport === 'mobile';

  // Si la consulta falla o no hay descuentos vigentes, se avisa en vez de dejar el hueco.
  if (offers.length === 0) {
    return (
      <section className={`pedestalCarouselSection pedestalCarouselSection--${viewport}`}>
        <Text size="sm" c="dimmed" ta="center" py="xl">
          No hay ofertas vigentes por ahora. Vuelve pronto para ver las prendas en descuento.
        </Text>
      </section>
    );
  }

  return (
    <section className={`pedestalCarouselSection pedestalCarouselSection--${viewport}`}>
      <Carousel
        slideSize={{ base: '100%', sm: '50%' }}
        slideGap="md"
        emblaOptions={{
          align: 'start',
          slidesToScroll: isMobile ? 1 : 2,
          loop: true,
        }}
        nextControlProps={{ 'aria-label': 'Siguiente slide' }}
        previousControlProps={{ 'aria-label': 'Slide anterior' }}
        classNames={{
          root: 'pedestalCarouselRoot',
          container: 'pedestalCarouselContainer',
          slide: 'pedestalCarouselSlide',
          control: 'pedestalCarouselControl',
        }}
      >
        {offers.map((offer) => (
          <Carousel.Slide key={`offer-${offer.id}`}>
            <OfferSlide offer={offer} />
          </Carousel.Slide>
        ))}
      </Carousel>
    </section>
  );
}

export default carousel;
