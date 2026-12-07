import { Carousel } from '@mantine/carousel';
import { Badge, Button, Paper, Text, Title } from '@mantine/core';
import { Link } from 'react-router';
import { useViewportType } from '../../hooks/useViewportType';
import type { ShopOffer } from '../../services/shopService';
import { shopImageUrl } from '../../utils/shopProduct';
import { formatPrice } from '../../utils/formatoPrecio';
import './carousel.css';

interface CarouselCardItem {
  id: string;
  image: string;
  title: string;
  category: string;
  ctaLabel: string;
  // ruta interna a la que lleva el botón de la tarjeta
  to: string;
}

const eclosetSlides: CarouselCardItem[] = [
  {
    id: 'ofertas-temporada',
    image:
      'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=800&q=80',
    title: 'Prendas esenciales para renovar tu clóset',
    category: 'Ofertas',
    ctaLabel: 'Ver ofertas',
    to: '/shop/catalog',
  },
  {
    id: 'colecciones-destacadas',
    image:
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=800&q=80',
    title: 'Combinaciones versátiles para el día a día',
    category: 'Colecciones',
    ctaLabel: 'Explorar colección',
    to: '/shop/catalog',
  },
  {
    id: 'novedades-semana',
    image:
      'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=800&q=80',
    title: 'Lo más reciente que llegó a Ecloset',
    category: 'Novedades',
    ctaLabel: 'Ver novedades',
    to: '/shop/catalog',
  },
  {
    id: 'estilo-personal',
    image:
      'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=800&q=80',
    title: 'Arma looks prácticos sin complicarte',
    category: 'Ecloset',
    ctaLabel: 'Conocer más',
    to: '/#about',
  },
];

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
          {offer.brand ?? offer.clotheType}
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
        Ver producto
      </Button>
    </Paper>
  );
}

interface SlideCardProps {
  item: CarouselCardItem;
}

function SlideCard({ item }: SlideCardProps) {
  return (
    <Paper
      shadow="md"
      p="xl"
      radius="md"
      style={{ backgroundImage: `url(${item.image})` }}
      className="pedestalCarouselCard"
    >
      <div className="pedestalCarouselCardOverlay" />

      <div className="pedestalCarouselCardContent">
        <Text className="pedestalCarouselCategory" size="xs">
          {item.category}
        </Text>
        <Title order={3} className="pedestalCarouselTitle">
          {item.title}
        </Title>
      </div>

      <Button
        component={Link}
        to={item.to}
        variant="white"
        color="dark"
        className="pedestalCarouselBtn"
      >
        {item.ctaLabel}
      </Button>
    </Paper>
  );
}

// slides de ofertas: ofertas reales de la tienda virtual + inspiración de la marca
function carousel({ offers = [] }: { offers?: ShopOffer[] }) {
  const viewport = useViewportType();
  const isMobile = viewport === 'mobile';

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

        {eclosetSlides.map((item) => (
          <Carousel.Slide key={item.id}>
            <SlideCard item={item} />
          </Carousel.Slide>
        ))}
      </Carousel>
    </section>
  );
}

export default carousel;