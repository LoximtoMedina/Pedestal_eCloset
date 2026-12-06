import { ActionIcon, Group, Stack, Text } from '@mantine/core';
import { IconBrandGithub } from '@tabler/icons-react';
import { Link } from 'react-router';
import { useViewportType } from '../../hooks/useViewportType';
import './footer.css';

interface FooterLinkItem {
  label: string;
  // ruta interna (react-router) o URL completa cuando es un enlace externo
  to: string;
  external?: boolean;
}

interface FooterGroupItem {
  title: string;
  links: FooterLinkItem[];
}

const footerGroups: FooterGroupItem[] = [
  {
    title: 'Explorar',
    links: [
      { label: 'Ofertas', to: '/#offers' },
      { label: 'Sobre Nosotros', to: '/#about' },
      { label: 'Novedades', to: '/shop/catalog' },
      { label: 'Colecciones', to: '/shop/catalog' },
    ],
  },
  {
    title: 'Contáctanos',
    links: [
      { label: 'Legal', to: '/legal' },
      { label: 'Contacto', to: '/#contact' },
    ],
  },
];

// repositorio público del proyecto: el único destino social que existe hoy
const GITHUB_URL = 'https://github.com/LoximtoMedina/Pedestal_eCloset';

function Footer() {
  const viewport = useViewportType();
  const isMobile = viewport === 'mobile';

  return (
    <footer className={`pedestalFooter pedestalFooter--${viewport}`}>
      <div className="pedestalFooterInner">
        {/* Columna izquierda: Marca + descripción + redes */}
        <div className="pedestalFooterBrand">
          <Text fw={700} size="lg" className="pedestalFooterTitleBrand">
            Pedestal
          </Text>
          <Text size="sm" className="pedestalFooterDescription">
            La tienda donde puedes elevar tu estilo con un espacio digital para organizar, descubrir y renovar tu clóset con estilo.
          </Text>

          <Group gap="xs" className="pedestalFooterSocial" justify={isMobile ? 'center' : 'flex-start'}>
            <ActionIcon
              component="a"
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="Repositorio de Pedestal en GitHub"
              variant="subtle"
              color="gray"
              size="lg"
              className="pedestalFooterSocialBtn"
            >
              <IconBrandGithub size={20} stroke={1.6} />
            </ActionIcon>
          </Group>
        </div>

        {/* Columnas derechas: Grupos de enlaces */}
        <div className="pedestalFooterGroups">
          {footerGroups.map((group) => (
            <div key={group.title} className="pedestalFooterColumn">
              <Text fw={600} size="sm" className="pedestalFooterColumnTitle">
                {group.title}
              </Text>

              <Stack gap={6} className="pedestalFooterLinkList">
                {group.links.map((item) =>
                  item.external ? (
                    <a
                      key={item.label}
                      href={item.to}
                      className="pedestalFooterLink"
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      {item.label}
                    </a>
                  ) : (
                    <Link key={item.label} to={item.to} className="pedestalFooterLink">
                      {item.label}
                    </Link>
                  )
                )}
              </Stack>
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
}

export default Footer;
