import type { Metadata } from "next";
import CookiePreferencesControl from "@/components/legal/cookie-preferences-control";
import { LEGAL_OPERATOR_NAME, SITE_NAME, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
    title: "Privacidad y Cookies",
    description: `Política de privacidad y cookies de ${SITE_NAME}.`,
    path: "/legal/privacidad",
});

function Section({
    id,
    title,
    children,
}: {
    id?: string;
    title: string;
    children: React.ReactNode;
}) {
    return (
        <section id={id} className="flex flex-col gap-3 scroll-mt-28">
            <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
                {title}
            </h2>
            <div className="flex flex-col gap-3 text-default-600 leading-relaxed text-sm sm:text-base">
                {children}
            </div>
        </section>
    );
}

export default function PrivacyPage() {
    return (
        <div className="w-full max-w-content mx-auto px-3 sm:px-6 py-12 sm:py-16 flex flex-col gap-10">
            <header className="flex flex-col gap-2">
                <h1 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight">
                    Política de Privacidad y Protección de Datos
                </h1>
                <p className="text-default-500 text-sm">
                    Última actualización: 3 de diciembre de 2026 · Conforme a la Ley N° 29733 (Perú) y estándares internacionales
                </p>
            </header>

            <Section title="1. Marco Legal y Compromiso de Privacidad">
                <p>
                    <strong className="text-foreground">Responsable del tratamiento:</strong> los datos personales
                    recolectados a través de chiv.app son tratados por{" "}
                    <strong className="text-foreground">{LEGAL_OPERATOR_NAME}</strong>, titular de {SITE_NAME}.
                    Contacto: <strong className="text-foreground">soporte@chiv.app</strong>.
                </p>
                <p>
                    En {SITE_NAME} valoramos y respetamos tu derecho a la privacidad. Esta Política de
                    Privacidad describe cómo recopilamos, utilizamos, almacenamos, divulgamos y protegemos
                    la información personal de nuestros usuarios (clientes y músicos).
                </p>
                <p>
                    El tratamiento de datos personales en {SITE_NAME} se realiza en estricto cumplimiento de la{" "}
                    <strong className="text-foreground">Ley N° 29733 (Ley de Protección de Datos Personales de la República del Perú)</strong>,
                    su Reglamento aprobado por <strong className="text-foreground">Decreto Supremo N° 003-2013-JUS</strong>, y las directivas
                    emitidas por la Autoridad Nacional de Protección de Datos Personales (ANPD).
                </p>
            </Section>

            <Section title="2. Datos personales que recolectamos">
                <p>Para la correcta prestación de nuestros servicios recolectamos las siguientes categorías de datos:</p>
                <ul className="list-disc pl-5 flex flex-col gap-2">
                    <li>
                        <strong className="text-foreground">Datos de cuenta y autenticación:</strong>{" "}
                        nombre, apellidos, dirección de correo electrónico, número de teléfono celular y contraseña cifrada.
                        Si eliges registrarte o autenticarte a través de servicios de terceros como{" "}
                        <strong className="text-foreground">Google</strong>, recopilamos tu nombre, correo electrónico verificado,
                        identificador único de usuario y foto de perfil autorizados por ti en la pantalla de consentimiento.
                    </li>
                    <li>
                        <strong className="text-foreground">Datos de perfil artístico (Músicos):</strong>{" "}
                        nombre artístico o de agrupación, biografía, géneros musicales, instrumentos, tarifas y precios por hora/show,
                        cobertura geográfica, fotografías, enlaces de video, y una firma digitalizada manuscrita empleada
                        exclusivamente para suscribir contratos de prestación de servicios musicales.
                    </li>
                    <li>
                        <strong className="text-foreground">Datos bancarios y de desembolso (Músicos):</strong>{" "}
                        entidad financiera, número de cuenta bancaria, Código de Cuenta Interbancario (CCI), número celular afiliado
                        a billeteras móviles (Yape / Plin), correo de cuenta Mercado Pago, así como nombre y documento de identidad (DNI/RUC)
                        del titular de la cuenta. Estos datos son de carácter estrictamente confidencial.
                    </li>
                    <li>
                        <strong className="text-foreground">Datos de transacciones y reservas:</strong>{" "}
                        fechas, horarios, ubicaciones de los eventos, requerimientos artísticos, mensajería interna entre
                        cliente y músico, contratos electrónicos celebrados, importes facturados y comprobantes de pago.
                    </li>
                    <li>
                        <strong className="text-foreground">Datos del asistente de WhatsApp (músicos y sus clientes):</strong>{" "}
                        si un músico conecta su número de WhatsApp Business, recibimos a través de Meta los mensajes de texto, las notas de voz,
                        las ubicaciones compartidas y los pies de foto de imágenes que sus clientes le envían, el número de teléfono, el nombre de usuario, el
                        identificador que Meta les asigna y el nombre de perfil de WhatsApp de esos clientes, y las respuestas que genera el asistente. Del músico guardamos el identificador y el número conectados y un token de acceso, almacenado cifrado.
                        Más detalle en la sección 5.
                    </li>
                    <li>
                        <strong className="text-foreground">Datos técnicos y de navegación:</strong>{" "}
                        dirección IP, tipo de navegador, sistema operativo, identificadores de sesión y registros de actividad para
                        fines de auditoría, seguridad y prevención de fraudes.
                    </li>
                </ul>
            </Section>

            <Section title="3. Pasarela de Pagos (Mercado Pago) y Seguridad Financiera">
                <p>
                    La seguridad de tus operaciones de pago es una prioridad fundamental. Los pagos con tarjeta de débito,
                    tarjeta de crédito, transferencias y otros medios electrónicos son procesados a través de la pasarela autorizada{" "}
                    <strong className="text-foreground">Mercado Pago Perú S.R.L.</strong> (o sus afiliadas de MercadoLibre).
                </p>
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex flex-col gap-2 text-sm">
                    <p className="font-semibold text-primary-text">
                        Compromiso de No Almacenamiento de Datos de Tarjetas (PCI-DSS)
                    </p>
                    <p>
                        {SITE_NAME}{" "}
                        <strong className="text-foreground">
                            NUNCA almacena, procesa ni tiene acceso a los números completos de tus tarjetas de crédito o débito,
                            fechas de vencimiento ni códigos de seguridad (CVV/CVC)
                        </strong>.
                        Toda captura de dichos datos se realiza de forma directa en el entorno seguro y cifrado de Mercado Pago,
                        el cual cuenta con la certificación de seguridad internacional{" "}
                        <strong className="text-foreground">PCI-DSS Nivel 1 (Payment Card Industry Data Security Standard)</strong>.
                    </p>
                </div>
                <p>
                    {SITE_NAME} únicamente recibe de Mercado Pago la confirmación del estado de la transacción (aprobado, pendiente o rechazado),
                    el código de referencia de la operación y el monto pagado para actualizar el estado de tu reserva y emitir los comprobantes pertinentes.
                </p>
                <p>
                    Respecto a los datos de cobro de los músicos (cuentas bancarias, CCI y números de billetera digital), estos se custodian bajo
                    mecanismos de cifrado y se emplean <strong className="text-foreground">únicamente</strong> para transferir el dinero acordado una vez
                    que el servicio musical ha sido ejecutado satisfactoriamente. Ningún cliente u otro usuario tiene acceso a dicha información financiera.
                </p>
            </Section>

            <Section title="4. Finalidad del Tratamiento de los Datos">
                <p>Tus datos personales son tratados para las siguientes finalidades legítimas:</p>
                <ul className="list-disc pl-5 flex flex-col gap-1.5">
                    <li>Gestionar la creación y mantenimiento de tu cuenta de usuario.</li>
                    <li>Permitir la publicación de perfiles artísticos, cotización y contratación de servicios musicales.</li>
                    <li>Procesar las reservas, formalizar contratos de prestación de servicios con firma electrónica y gestionar pagos y desembolsos.</li>
                    <li>Responder por WhatsApp, a nombre del músico y solo cuando el cliente escribe primero, consultas de tarifas y disponibilidad mediante el asistente, y entregar el enlace para completar la reserva y el pago.</li>
                    <li>Garantizar la seguridad de la plataforma, prevenir fraudes, usurpación de identidad y actividades ilícitas.</li>
                    <li>Remitir notificaciones transaccionales y operativas (confirmación de reserva, avisos de pago y de cambios en tu reserva) mediante correo electrónico o mensajería.</li>
                    <li>Atender solicitudes y reclamos mediante nuestro centro de soporte y mediación.</li>
                    <li>Cumplir con mandatos judiciales, normativas tributarias (SUNAT) y demás obligaciones legales aplicables en el Perú.</li>
                </ul>
            </Section>

            <Section id="asistente-whatsapp" title="5. Asistente de WhatsApp para músicos">
                <p>
                    Los músicos pueden, de forma opcional, conectar el número de su app WhatsApp Business para que un asistente de {SITE_NAME}
                    responda las consultas que sus clientes les envían. El asistente{" "}
                    <strong className="text-foreground">solo responde a mensajes que el cliente envió primero</strong>: nunca inicia
                    conversaciones ni envía mensajes masivos, publicitarios o de plantilla. Si el músico responde desde su celular, el asistente
                    se pausa en esa conversación, y el músico puede desactivarlo en cualquier momento.
                </p>
                <p>
                    <strong className="text-foreground">Datos que recibimos de Meta (WhatsApp Business Platform):</strong> los mensajes de texto,
                    las notas de voz, las ubicaciones compartidas y los pies de foto de las imágenes que los clientes envían al número conectado
                    (las imágenes en sí no se descargan), su número de teléfono (si lo muestran), su nombre de usuario, el identificador
                    que Meta les asigna y su nombre de perfil de WhatsApp. Los usamos
                    únicamente para reconocer que es la misma persona, responder esa consulta, calcular la cotización según las tarifas que el músico configuró en {SITE_NAME} y
                    generar el enlace de reserva y pago. Al conectar una cuenta, Meta puede enviarnos además el historial reciente de chats y
                    la lista de contactos de la app; {SITE_NAME} no los guarda ni los utiliza.
                </p>
                <p>
                    <strong className="text-foreground">Procesamiento con inteligencia artificial:</strong> para redactar las respuestas, el texto de
                    los mensajes y, cuando se reciben notas de voz, el audio se envían a un modelo de inteligencia artificial de Google (Gemini),
                    que actúa como encargado del tratamiento. {SITE_NAME} no usa estos datos con fines publicitarios, no los vende y no los
                    comparte con terceros distintos de los proveedores indicados en la sección 8.
                </p>
                <p>
                    <strong className="text-foreground">Control del músico:</strong> el músico puede desconectar su WhatsApp desde {SITE_NAME} o desde
                    su app WhatsApp Business. Al desconectar eliminamos el token de acceso y la vinculación del número. Los clientes que quieran que
                    eliminemos su conversación pueden solicitarlo según la sección 10.
                </p>
            </Section>

            <Section title="6. Política de Datos de Usuario de Google (Google API Services User Data Policy)">
                <p>
                    En caso de utilizar el inicio de sesión con Google, el uso y transferencia a cualquier otra aplicación de la información
                    recibida de las APIs de Google por parte de {SITE_NAME} se apega a la{" "}
                    <strong className="text-foreground">Google API Services User Data Policy</strong>, incluidos los requisitos de Uso Limitado
                    (<em>Limited Use requirements</em>).
                </p>
                <p>
                    {SITE_NAME} no comercializa, transfiere ni utiliza los datos de perfil de Google para fines publicitarios, creación de perfiles
                    de comportamiento ajenos a la app, ni para el entrenamiento de tecnologías de inteligencia artificial general.
                </p>
            </Section>

            <Section id="cookies" title="7. Cookies y Almacenamiento de Sesión">
                <p>
                    {SITE_NAME} utiliza cookies técnicas y de seguridad indispensables para el funcionamiento y la integridad del servicio:
                </p>
                <ul className="list-disc pl-5 flex flex-col gap-1.5">
                    <li>
                        <code className="px-1.5 py-0.5 rounded bg-default-100 text-foreground text-xs">access_token</code>:
                        cookie protegida con atributos HTTP-Only, Secure y SameSite para mantener tu sesión autenticada sin exposición a ataques XSS.
                    </li>
                    <li>
                        <code className="px-1.5 py-0.5 rounded bg-default-100 text-foreground text-xs">oauth_pending</code>:
                        cookie temporal y cifrada que vincula la autorización inicial de Google con la selección de tu rol en la plataforma.
                    </li>
                </ul>
                <p>
                    <strong className="text-foreground">Analítica (opcional):</strong> solo si aceptas el aviso de cookies, cargamos{" "}
                    <strong className="text-foreground">Google Analytics</strong> y{" "}
                    <strong className="text-foreground">Microsoft Clarity</strong> para medir cómo se usa el sitio (páginas visitadas,
                    mapas de calor, interacciones anónimas, tipo de dispositivo y origen de la visita). Microsoft Clarity enmascara
                    automáticamente campos de formularios y contraseñas, y está deshabilitado por diseño en pantallas de autenticación,
                    pagos, administración, mensajería y datos personales o financieros. Si eliges &quot;Solo esenciales&quot;, ninguna
                    herramienta de analítica se carga. Puedes modificar o revocar tu consentimiento en cualquier momento desde el control
                    de abajo.
                </p>
                <CookiePreferencesControl />
                <p>
                    No usamos cookies publicitarias ni vendemos hábitos de navegación a anunciantes.
                </p>
            </Section>

            <Section title="8. Transferencia y Destinatarios de los Datos">
                <p>
                    Tus datos personales no serán vendidos ni compartidos con fines comerciales. Únicamente se transfieren o comunican a:
                </p>
                <ul className="list-disc pl-5 flex flex-col gap-1.5">
                    <li>
                        <strong className="text-foreground">La contraparte de la reserva:</strong> los datos estrictamente necesarios para la ejecución del evento (nombres, contacto directo y detalles del servicio musical acordado).
                    </li>
                    <li>
                        <strong className="text-foreground">Proveedores de servicios esenciales (Encargados del Tratamiento):</strong> empresas de infraestructura en la nube (Google Cloud Platform con altos estándares de seguridad física y lógica ISO/IEC 27001), plataformas de pago (Mercado Pago Perú S.R.L.), servicios de envío de correos transaccionales (Brevo), Meta Platforms (WhatsApp Business Platform) como canal de mensajería del asistente y Google (modelo de inteligencia artificial Gemini) para generar las respuestas del asistente de WhatsApp, todos ellos sujetos a estrictos acuerdos de confidencialidad y protección de datos.
                    </li>
                    <li>
                        <strong className="text-foreground">Autoridades competentes:</strong> cuando sea requerido formalmente por mandato legal, fiscal o judicial en el marco de la legislación peruana.
                    </li>
                </ul>
                <p>
                    <strong className="text-foreground">Flujo transfronterizo de datos personales:</strong> conforme a la Ley N° 29733 y su
                    Reglamento, informamos expresamente que para operar la plataforma realizamos transferencia internacional de datos hacia
                    servidores ubicados fuera del Perú de los siguientes encargados del tratamiento, todos sujetos a estándares
                    internacionales de seguridad y confidencialidad: <strong className="text-foreground">Google LLC</strong> (Estados Unidos —
                    infraestructura en Google Cloud Platform, Google Maps, inteligencia artificial Gemini y, solo con consentimiento, Google
                    Analytics), <strong className="text-foreground">Microsoft Corporation</strong> (Estados Unidos — Microsoft Clarity, solo
                    con consentimiento de cookies y excluido de rutas críticas), <strong className="text-foreground">Meta Platforms, Inc.</strong>{" "}
                    (Estados Unidos — WhatsApp Business Platform para músicos que conectan el asistente),{" "}
                    <strong className="text-foreground">Brevo / Sendinblue SAS</strong> (Francia / Unión Europea — envío de correos
                    transaccionales) y <strong className="text-foreground">Mercado Pago</strong> (Perú y afiliadas regionales — procesamiento
                    de pagos).
                </p>
            </Section>

            <Section title="9. Plazo de Conservación de Datos">
                <p>
                    Los datos personales se conservarán mientras mantengas activa tu cuenta en {SITE_NAME}. Una vez solicitada la cancelación o eliminación de tu cuenta,
                    los datos serán bloqueados y conservados únicamente durante los plazos legalmente exigibles para la atención de responsabilidades contractuales,
                    civiles o tributarias (conforme al Código Tributario del Perú ante la SUNAT, que exige la custodia de información transaccional por un plazo mínimo de 5 años).
                    Transcurrido dicho periodo, se procederá a su eliminación segura o anonimización definitiva.
                </p>
                <p>
                    <strong className="text-foreground">Conversaciones del asistente de WhatsApp:</strong> se conservan mientras el músico mantenga activa su cuenta
                    y se eliminan o anonimizan cuando el músico o el cliente lo solicitan conforme a la sección 10, o al cancelarse la cuenta del músico.
                    El músico también puede eliminar conversaciones desde {SITE_NAME}; si las atendía personalmente, se conservan solo el número y el identificador de WhatsApp para que el asistente no vuelva a responder. Los mensajes nuevos de las personas que el músico bloquea no se guardan; solo su número, usuario e identificador, para reconocerlas y respetar el bloqueo. Al desconectar el WhatsApp, el token de acceso y la vinculación del número se eliminan de inmediato.
                </p>
            </Section>

            <Section id="eliminacion-datos" title="10. Ejercicio de Derechos ARCO y Eliminación de Datos de Usuario (Facebook / Google / WhatsApp)">
                <p>
                    De conformidad con la Ley N° 29733 y los lineamientos de las plataformas de autenticación (Meta / Facebook y Google),
                    tienes derecho a solicitar la eliminación o cancelación definitiva de tus datos personales y cuentas vinculadas en cualquier momento:
                </p>
                <ul className="list-disc pl-5 flex flex-col gap-1.5">
                    <li><strong className="text-foreground">Acceso:</strong> conocer qué datos tuyos poseemos, su origen y la finalidad de su tratamiento.</li>
                    <li><strong className="text-foreground">Rectificación:</strong> solicitar la actualización, precisión o corrección de datos inexactos o incompletos.</li>
                    <li><strong className="text-foreground">Cancelación:</strong> solicitar la supresión de tus datos cuando hayan dejado de ser necesarios o pertinentes.</li>
                    <li><strong className="text-foreground">Oposición:</strong> negarte al tratamiento de tus datos para finalidades específicas por motivos fundados y legítimos.</li>
                </ul>
                <p>
                    Para ejercer tus derechos ARCO, puedes presentar una solicitud a través del módulo de{" "}
                    <strong className="text-foreground">Ayuda y Soporte</strong> dentro de la plataforma o escribiendo al correo electrónico{" "}
                    <strong className="text-foreground">soporte@chiv.app</strong>, adjuntando una copia o escaneo de tu documento de identidad (DNI o Pasaporte) para validar tu titularidad.
                    Tus solicitudes serán atendidas dentro de los plazos fijados por ley (hasta 20 días hábiles para el derecho de acceso y hasta 10 días hábiles para rectificación, cancelación u oposición).
                </p>
            </Section>

            <Section title="11. Medidas de Seguridad">
                <p>
                    {SITE_NAME} adopta medidas técnicas, organizativas y legales apropiadas para salvaguardar la confidencialidad, integridad y disponibilidad
                    de los datos personales, mitigando riesgos de acceso no autorizado, alteración, pérdida o divulgación indebida. Esto incluye comunicaciones
                    cifradas mediante protocolos TLS/HTTPS, contraseñas protegidas con algoritmos de hash criptográfico unidireccional y políticas estrictas de control de acceso basadas en el principio de mínimo privilegio.
                </p>
            </Section>

            <Section title="12. Modificaciones y Contacto">
                <p>
                    Nos reservamos el derecho de modificar esta Política de Privacidad para adecuarla a novedades legislativas o mejoras en la plataforma.
                    Cualquier cambio sustancial será comunicado mediante la app o al correo electrónico registrado.
                </p>
                <p>
                    Para cualquier consulta sobre el tratamiento de tus datos personales, puedes contactarnos a través del botón de{" "}
                    <span className="text-foreground font-semibold">ayuda y comentarios</span> en la app o enviando un mensaje a{" "}
                    <span className="text-foreground font-semibold">soporte@chiv.app</span>.
                </p>
            </Section>
        </div>
    );
}

