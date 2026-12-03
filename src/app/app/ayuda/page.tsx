export default function Ayuda() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Ayuda</h1>
        <p className="mt-1 text-sm text-muted">Conceptos clave para operar tus números sin sorpresas.</p>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold">¿Qué es Coexistence?</h2>
        <p className="mt-2 text-sm text-muted">
          La empresa sigue usando su número en la app de WhatsApp Business y, al mismo tiempo, la API oficial
          de Meta funciona en ese mismo número. EasyCoexistence hace la conexión y el monitoreo; los mensajes
          nunca pasan por aquí.
        </p>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold">¿A dónde van los mensajes?</h2>
        <p className="mt-2 text-sm text-muted">
          Meta entrega los mensajes directo al <b>webhook</b> que definas (tu otro panel). En la pestaña Webhook
          de cada conexión puedes cambiarlo o probarlo.
        </p>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold">¿Por qué se cae un número?</h2>
        <p className="mt-2 text-sm text-muted">
          La causa más común es la regla de 14 días: si la app de WhatsApp Business no se abre en 14 días, Meta
          desconecta el número. También puede pasar por calidad en rojo o por un bloqueo de envío. El panel
          muestra alertas cuando ocurre.
        </p>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold">¿Qué datos necesito para mi otro panel?</h2>
        <p className="mt-2 text-sm text-muted">
          Phone Number ID, WABA ID, número y Access Token. Están en la pestaña Resumen con botón de copiar.
          No se guarda el token: se pide a Easy cuando lo necesitas.
        </p>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold">Alertas y destinos</h2>
        <p className="mt-2 text-sm text-muted">
          En Configuración puedes añadir destinos de Slack o webhooks propios. Cada cuenta recibe sus
          propias alertas de caída, calidad y tokens. Las URLs se guardan cifradas y solo se envían
          cuando se abre una alerta nueva.
        </p>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold">Webhooks de ciclo de vida</h2>
        <p className="mt-2 text-sm text-muted">
          Son distintos de las alertas: sirven para que tu sistema sepa cuándo se conecta un número,
          cambia su calidad o se abre una alerta. Se firman con HMAC SHA-256 y puedes rotar el secreto
          desde Configuración. Los eventos no incluyen mensajes ni tokens.
        </p>
      </div>

      <div className="card p-6">
        <h2 className="font-semibold">Enlaces de onboarding</h2>
        <p className="mt-2 text-sm text-muted">
          En Desarrolladores puedes crear enlaces de un solo uso para que tus clientes conecten su
          número con su propia cuenta. El cliente ve tu marca, pero el popup de Meta siempre muestra
          al proveedor de tecnología correspondiente.
        </p>
      </div>
    </div>
  );
}
