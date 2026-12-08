/* ==========================================================================
   1. DEPENDENCIAS DE LA PÁGINA LEGAL
   ========================================================================== */
import { Link } from 'react-router';
import { useShopHeaderItems } from '../../hooks/useShopHeaderItems';
import './legal.css';

/* ==========================================================================
   2. ÍNDICE DE LA PÁGINA
   --------------------------------------------------------------------------
   El índice y el cuerpo comparten esta lista para que los enlaces y los
   títulos nunca se desalineen.
   ========================================================================== */
const LEGAL_SECTIONS = [
  { id: 'quienes-somos', title: 'Quiénes somos' },
  { id: 'cuenta', title: 'Cuenta y uso del sitio' },
  { id: 'pedidos', title: 'Precios, pedidos y pagos' },
  { id: 'envios', title: 'Envíos y entregas' },
  { id: 'devoluciones', title: 'Cambios y devoluciones' },
  { id: 'cupones', title: 'Cupones y promociones' },
  { id: 'ecloset', title: 'Tu eCloset' },
  { id: 'privacidad', title: 'Privacidad y datos personales' },
  { id: 'cookies', title: 'Cookies y almacenamiento' },
  { id: 'propiedad', title: 'Propiedad intelectual' },
  { id: 'responsabilidad', title: 'Responsabilidad' },
  { id: 'cambios', title: 'Cambios y ley aplicable' },
  { id: 'contacto', title: 'Contacto' },
];

/* ==========================================================================
   3. COMPONENTE PRINCIPAL
   ========================================================================== */
function Legal() {
  // enlace al carrito en el header, como en el resto de la tienda
  useShopHeaderItems();

  return (
    <main className="legal-page">
      <div className="legal-container">
        <header className="legal-head">
          <p className="legal-eyebrow">Información legal</p>
          <h1>Legal</h1>
          <p className="legal-intro">
            Condiciones de uso, condiciones de compra y tratamiento de tus datos personales en la
            plataforma PEDESTAL.
          </p>
          <p className="legal-updated">Última actualización: 6 de diciembre de 2026</p>
        </header>

        <div className="legal-layout">
          {/* Índice lateral con anclas a cada sección */}
          <nav className="legal-toc" aria-label="Contenido de la información legal">
            <h2>Contenido</h2>
            <ol>
              {LEGAL_SECTIONS.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="legal-body">
            <section className="legal-section" id="quienes-somos">
              <h2>1. Quiénes somos</h2>
              <p>
                PEDESTAL es una empresa hondureña dedicada a la comercialización de prendas de
                vestir y accesorios a través de una plataforma digital que integra tres módulos:
                <strong> ERP</strong> para la gestión empresarial, <strong>eCommerce</strong> para
                las compras en línea y <strong>eCloset</strong> para organizar tu guardarropa.
              </p>
              <p>
                Nuestro catálogo inicial incluye camisas, camisetas, pantalones, chaquetas y
                accesorios. Cada interacción con PEDESTAL está pensada para reflejar elegancia,
                confianza y calidad.
              </p>
              <p>
                Este documento reúne las reglas de uso del sitio, las condiciones que aplican a tus
                compras y la forma en que tratamos tu información. Al crear una cuenta o hacer un
                pedido aceptas lo que aquí se describe.
              </p>
            </section>

            <section className="legal-section" id="cuenta">
              <h2>2. Cuenta y uso del sitio</h2>
              <p>
                Para comprar, guardar direcciones y usar eCloset necesitas una cuenta. Debes tener
                capacidad legal para contratar y proporcionar información veraz, completa y
                actualizada.
              </p>
              <ul>
                <li>
                  Tu usuario y contraseña son personales: eres responsable de mantenerlos en
                  reserva y de la actividad que ocurra con ellos.
                </li>
                <li>
                  Avísanos de inmediato si detectas un uso no autorizado de tu cuenta para bloquear
                  el acceso.
                </li>
                <li>
                  No está permitido usar la plataforma para fines ilícitos, intentar acceder a
                  cuentas ajenas, extraer datos de forma automatizada ni interferir con el
                  funcionamiento del sitio.
                </li>
              </ul>
              <p>
                Podemos suspender o cerrar una cuenta que incumpla estas reglas, previa
                comunicación cuando sea posible.
              </p>
            </section>

            <section className="legal-section" id="pedidos">
              <h2>3. Precios, pedidos y pagos</h2>
              <p>
                Los precios se muestran en lempiras (L) y <strong>no incluyen el ISV</strong>. El
                impuesto y el envío se agregan en el resumen del checkout; el precio final puede
                variar si cambian las existencias, los descuentos o el cupón aplicado.
              </p>
              <ul>
                <li>
                  Un pedido queda confirmado cuando el pago es autorizado y recibes la confirmación
                  en pantalla; después puedes seguirlo desde <em>Mis pedidos</em>.
                </li>
                <li>
                  Si una prenda se agota después de tu compra, te contactamos para ofrecerte un
                  cambio o el reembolso del monto correspondiente.
                </li>
                <li>
                  El cobro se realiza a la tarjeta guardada que elijas. De la tarjeta solo
                  conservamos la marca, los últimos cuatro dígitos, el titular y la fecha de
                  vencimiento: nunca almacenamos el número completo ni el código de seguridad.
                </li>
              </ul>
            </section>

            <section className="legal-section" id="envios">
              <h2>4. Envíos y entregas</h2>
              <p>
                Entregamos en todo Honduras. El tiempo estimado es de <strong>2 a 5 días hábiles</strong>{' '}
                a partir de la confirmación del pago. En esta versión el envío en línea es{' '}
                <strong>gratuito</strong>; cuando se habilite el cálculo por zona, el costo se
                mostrará en el resumen antes de confirmar.
              </p>
              <p>
                La dirección de envío es responsabilidad del cliente: si los datos están incompletos
                o son incorrectos, la entrega puede retrasarse o devolverse, y el nuevo envío puede
                generar un costo adicional.
              </p>
            </section>

            <section className="legal-section" id="devoluciones">
              <h2>5. Cambios y devoluciones</h2>
              <p>
                Puedes solicitar un cambio o la devolución dentro de los{' '}
                <strong>15 días calendario</strong> siguientes a la entrega, siempre que la prenda
                esté sin uso, con sus etiquetas y en su empaque original.
              </p>
              <ul>
                <li>
                  La solicitud se hace desde <em>Mis pedidos</em>, indicando el motivo del cambio o
                  la devolución.
                </li>
                <li>
                  Por razones de higiene, no aceptamos cambios ni devoluciones de ropa interior ni
                  de trajes de baño, salvo que el producto llegue defectuoso.
                </li>
                <li>
                  Si el producto presenta un defecto o el error es nuestro, cubrimos el envío de
                  regreso; en los demás casos, el costo corre por cuenta del cliente.
                </li>
                <li>
                  El reembolso se realiza por el mismo medio de pago utilizado en la compra, una vez
                  revisado el producto.
                </li>
              </ul>
            </section>

            <section className="legal-section" id="cupones">
              <h2>6. Cupones y promociones</h2>
              <p>
                Los cupones son códigos promocionales con vigencia y condiciones propias. Salvo que
                se indique lo contrario, se aplica un cupón por pedido, no son acumulables entre sí
                y no son canjeables por dinero en efectivo.
              </p>
              <p>
                Podemos cancelar o corregir una promoción cuando detectemos un uso indebido, un
                error evidente en el precio o en las condiciones publicadas.
              </p>
            </section>

            <section className="legal-section" id="ecloset">
              <h2>7. Tu eCloset</h2>
              <p>
                eCloset te permite guardar prendas, crear combinaciones y probar tu ropa en modelos
                virtuales. Las fotografías, poses y conjuntos que subas son tuyos: los usamos
                únicamente para mostrarte y conservar tu guardarropa dentro de la plataforma.
              </p>
              <p>
                No publicamos tu contenido sin tu autorización. Puedes eliminarlo en cualquier
                momento y, al hacerlo, dejamos de usarlo para prestarte el servicio.
              </p>
            </section>

            <section className="legal-section" id="privacidad">
              <h2>8. Privacidad y datos personales</h2>
              <p>
                Para operar la tienda recopilamos los datos que nos entregas al registrarte, comprar
                y usar eCloset:
              </p>
              <ul>
                <li>Identificación: nombres, apellidos y número de documento.</li>
                <li>Contacto: correo electrónico y teléfono.</li>
                <li>Envío: dirección, ciudad y direcciones guardadas.</li>
                <li>Cuenta: nombre de usuario y contraseña, que se almacena cifrada.</li>
                <li>Compras: pedidos, facturas e historial de movimientos.</li>
                <li>Pago: marca de la tarjeta, últimos cuatro dígitos, titular y vencimiento.</li>
              </ul>
              <p>
                Usamos esta información para procesar pedidos, coordinar entregas, atender
                devoluciones, brindar soporte, mantener la seguridad de tu cuenta y enviarte avisos
                relacionados con tus compras.
              </p>
              <p>
                No vendemos ni alquilamos tus datos. Los compartimos solo con los proveedores
                necesarios para completar el servicio —por ejemplo, la pasarela de pago o el
                transporte de tu pedido— y únicamente con la información indispensable.
              </p>
              <p>
                Puedes solicitar el acceso, la rectificación, la cancelación o la oposición al
                tratamiento de tus datos escribiéndonos por el formulario de contacto e indicando
                “Datos personales” en el asunto.
              </p>
            </section>

            <section className="legal-section" id="cookies">
              <h2>9. Cookies y almacenamiento</h2>
              <p>
                Usamos almacenamiento del navegador para mantener tu sesión iniciada, conservar el
                carrito y recordar tu preferencia de tema claro u oscuro. No utilizamos estos datos
                para perfilarte con fines publicitarios.
              </p>
              <p>
                Puedes borrar esa información desde tu navegador; ten en cuenta que algunas
                funciones, como el carrito o el acceso a tu cuenta, dejarán de funcionar hasta que
                vuelvas a iniciar sesión.
              </p>
            </section>

            <section className="legal-section" id="propiedad">
              <h2>10. Propiedad intelectual</h2>
              <p>
                La marca PEDESTAL, el logotipo inspirado en un pedestal griego, su identidad visual
                —negro ébano, blanco mármol y dorado imperial—, los textos, las fotografías y el
                código de la plataforma son propiedad de PEDESTAL o se usan con autorización.
              </p>
              <p>
                No se permite reproducir, distribuir ni modificar estos contenidos sin permiso
                escrito. Las marcas de las prendas que se venden pertenecen a sus respectivos
                titulares.
              </p>
            </section>

            <section className="legal-section" id="responsabilidad">
              <h2>11. Responsabilidad</h2>
              <p>
                Trabajamos para que el sitio esté disponible y la información sea correcta, pero
                puede haber interrupciones por mantenimiento o fallas técnicas. Si detectamos un
                error evidente en un precio o en la descripción de un producto, te contactamos antes
                de cobrar para confirmar o anular el pedido.
              </p>
              <p>
                El sitio puede incluir enlaces a páginas de terceros; no somos responsables de su
                contenido ni de sus políticas.
              </p>
            </section>

            <section className="legal-section" id="cambios">
              <h2>12. Cambios y ley aplicable</h2>
              <p>
                Podemos actualizar este documento para reflejar cambios en el servicio o en la
                normativa. La versión vigente es la publicada en esta página, con su fecha de
                actualización.
              </p>
              <p>
                Estas condiciones se rigen por las leyes de la República de Honduras. Cualquier
                controversia se resolverá primero mediante comunicación directa con nuestro equipo
                de atención al cliente.
              </p>
            </section>

            <section className="legal-section" id="contacto">
              <h2>13. Contacto</h2>
              <p>
                Para consultas sobre pedidos, envíos, devoluciones o datos personales, escríbenos
                desde el <Link to="/#contact">formulario de contacto</Link> del sitio. Si tu consulta
                es sobre un pedido específico, incluye el número que aparece en{' '}
                <Link to="/shop/my-orders">Mis pedidos</Link> para responderte más rápido.
              </p>
              <p className="legal-note">
                Por seguridad, nunca compartas el número completo de tu tarjeta, su código de
                seguridad ni tu contraseña por correo o mensaje: no los solicitamos por esos medios.
              </p>
            </section>
          </article>
        </div>
      </div>
    </main>
  );
}

export default Legal;
