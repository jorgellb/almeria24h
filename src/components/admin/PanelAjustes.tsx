import React, { useCallback, useEffect, useState } from 'react';
import { Save, Loader2, Check, AlertCircle, RotateCcw } from 'lucide-react';
// Sólo tipos y límites: importar el módulo con las consultas arrastraría `pg`
// al navegador y dejaría el panel sin montar.
import {
  AJUSTES_POR_DEFECTO,
  LIMITES_AJUSTES,
  MUNICIPIOS_AEMET,
  TEXTOS_AJUSTES,
  type AjustesSitio,
} from '../../lib/cms/ajustesTipos';

/**
 * Ajustes del sitio.
 *
 * La vista previa aplica los tamaños en el momento, sin guardar, para poder
 * tantear el logo sin desplegar. Lo guardado es lo que verá la web.
 */
export const PanelAjustes: React.FC = () => {
  const [ajustes, setAjustes] = useState<AjustesSitio | null>(null);
  const [estado, setEstado] = useState<'limpio' | 'guardando' | 'guardado' | 'error'>('limpio');
  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch('/api/admin/ajustes');
    const d = await r.json();
    if (!r.ok) {
      setMensaje(d.error ?? 'No se pudieron cargar los ajustes');
      setEstado('error');
      return;
    }
    setAjustes(d.ajustes);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const cambiar = (patch: Partial<AjustesSitio>) => {
    setAjustes((prev) => (prev ? { ...prev, ...patch } : prev));
    setEstado('limpio');
  };

  const guardar = async () => {
    if (!ajustes) return;
    setEstado('guardando');
    setMensaje(null);

    const r = await fetch('/api/admin/ajustes', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ajustes),
    });
    const d = await r.json();

    if (!r.ok) {
      setEstado('error');
      setMensaje(d.error ?? 'No se pudo guardar');
      return;
    }
    setAjustes(d.ajustes);
    setEstado('guardado');
  };

  if (!ajustes) {
    return (
      <p className="flex items-center gap-2 text-zinc-500 py-12">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando…
      </p>
    );
  }

  // Se reutiliza el validador de la definición para no tener la regla escrita
  // en dos sitios que puedan acabar divergiendo.
  const municipioValido =
    TEXTOS_AJUSTES.aemetMunicipio.validar(ajustes.aemetMunicipio ?? '') !== null;

  const esConocido = MUNICIPIOS_AEMET.some((m) => m.codigo === ajustes.aemetMunicipio);

  return (
    <div className="max-w-2xl space-y-6">
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-5">
        <div>
          <h2 className="font-serif-title text-xl font-black">Tamaño del logo</h2>
          <p className="mt-1 text-sm text-zinc-500">
            La vista previa cambia al instante; en la web se aplica al guardar.
          </p>
        </div>

        {/* Vista previa: el logo real, al tamaño que se está eligiendo. */}
        <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900 p-5 flex items-center justify-center">
          <img
            src="/img/Actualidad-Almanzora_Logo2.jpg"
            alt="Vista previa del logo"
            className="logo-marca"
            style={{ height: ajustes.logoAltoEscritorio, mixBlendMode: 'multiply' }}
          />
        </div>

        <Deslizador
          etiqueta="Cabecera en escritorio"
          valor={ajustes.logoAltoEscritorio}
          limites={LIMITES_AJUSTES.logoAltoEscritorio}
          onChange={(v) => cambiar({ logoAltoEscritorio: v })}
        />
        <Deslizador
          etiqueta="Cabecera en móvil"
          valor={ajustes.logoAltoMovil}
          limites={LIMITES_AJUSTES.logoAltoMovil}
          onChange={(v) => cambiar({ logoAltoMovil: v })}
        />
        <Deslizador
          etiqueta="Pie de página"
          valor={ajustes.logoAltoPie}
          limites={LIMITES_AJUSTES.logoAltoPie}
          onChange={(v) => cambiar({ logoAltoPie: v })}
        />

      </section>

      {/*
        Los datos de la casa. Estaban escritos en el código del pie, así que
        cambiar el nombre de quien dirige el diario o la frecuencia de la
        emisora obligaba a un despliegue.
      */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div>
          <h2 className="font-serif-title text-xl font-black">Datos del diario</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Salen en el pie de todas las páginas.
          </p>
        </div>

        <CampoTexto
          etiqueta="Dirección"
          ayuda="Quien dirige el diario. Aparece bajo el logo del pie."
          valor={ajustes.director}
          maximo={80}
          onChange={(v) => cambiar({ director: v })}
        />

        <CampoTexto
          etiqueta="Frecuencia de la radio"
          ayuda="Tal cual quieras que se lea. Por ejemplo: 105.6 FM."
          valor={ajustes.radioFrecuencia}
          maximo={30}
          onChange={(v) => cambiar({ radioFrecuencia: v })}
        />

        <CampoTexto
          etiqueta="Qué es este periódico"
          ayuda="Dos o tres líneas. Es lo que se lee bajo el logo del pie."
          valor={ajustes.descripcionDiario}
          maximo={400}
          lineas={3}
          onChange={(v) => cambiar({ descripcionDiario: v })}
        />
      </section>

      {/*
        Contacto. El correo estaba escrito en el código y estaba VACÍO, así que
        la única página de contacto del periódico no ofrecía ninguna forma de
        contactar: enseñaba un «estamos preparando la vía».
      */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div>
          <h2 className="font-serif-title text-xl font-black">Contacto</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Lo que sale en la página de contacto. Si dejas el correo vacío, la
            página lo dice en vez de enseñar un enlace a ninguna parte.
          </p>
        </div>

        <CampoTexto
          etiqueta="Correo de la redacción"
          ayuda="Por ejemplo: redaccion@actualidadalmanzora.es"
          valor={ajustes.contactoEmail}
          maximo={120}
          onChange={(v) => cambiar({ contactoEmail: v })}
        />

        <CampoTexto
          etiqueta="Teléfono"
          ayuda="Opcional. Si lo dejas vacío no se enseña."
          valor={ajustes.contactoTelefono}
          maximo={24}
          onChange={(v) => cambiar({ contactoTelefono: v })}
        />
      </section>

      {/*
        Datos registrales. Los citan las tres páginas legales y la LSSI obliga a
        tenerlos al día; estaban en el código, así que un cambio de domicilio
        social necesitaba desplegar.
      */}
      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div>
          <h2 className="font-serif-title text-xl font-black">Datos registrales</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Salen en el aviso legal y en la política de privacidad. Cámbialos
            sólo si han cambiado de verdad en el registro.
          </p>
        </div>

        <CampoTexto
          etiqueta="Razón social"
          ayuda="El nombre de la sociedad, tal cual figura en el registro."
          valor={ajustes.titularRazonSocial}
          maximo={120}
          onChange={(v) => cambiar({ titularRazonSocial: v })}
        />

        <CampoTexto
          etiqueta="NIF"
          ayuda="Sin espacios ni guiones."
          valor={ajustes.titularNif}
          maximo={10}
          onChange={(v) => cambiar({ titularNif: v })}
        />

        <CampoTexto
          etiqueta="Domicilio social"
          ayuda="En una línea, con código postal y provincia."
          valor={ajustes.titularDomicilio}
          maximo={200}
          lineas={2}
          onChange={(v) => cambiar({ titularDomicilio: v })}
        />

        <CampoTexto
          etiqueta="Última revisión de las legales"
          ayuda="En formato AAAA-MM-DD. Cámbiala cada vez que se revise el texto."
          valor={ajustes.legalRevision}
          maximo={10}
          onChange={(v) => cambiar({ legalRevision: v })}
        />
      </section>

      <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div>
          <h2 className="font-serif-title text-xl font-black">El tiempo</h2>
          <p className="mt-1 text-sm text-zinc-500">
            La predicción que sale en la cabecera, junto a la fecha. La sirve
            AEMET.
          </p>
        </div>

        <label className="block">
          <span className="block text-xs font-bold uppercase tracking-wide text-zinc-500 mb-2">
            Municipio
          </span>
          <select
            value={esConocido ? ajustes.aemetMunicipio : 'otro'}
            onChange={(e) => {
              if (e.target.value !== 'otro') cambiar({ aemetMunicipio: e.target.value });
            }}
            className="w-full max-w-xs px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-brand-600"
          >
            {MUNICIPIOS_AEMET.map((m) => (
              <option key={m.codigo} value={m.codigo}>
                {m.nombre}
              </option>
            ))}
            <option value="otro">Otro (escribir el código)</option>
          </select>
        </label>

        <label className="block">
          <span className="block text-xs font-bold uppercase tracking-wide text-zinc-500 mb-2">
            O código INE de otro municipio
          </span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={5}
            value={ajustes.aemetMunicipio}
            onChange={(e) => cambiar({ aemetMunicipio: e.target.value.replace(/\D/g, '') })}
            className="w-32 px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-600"
            aria-describedby="ayuda-municipio"
          />
          <span id="ayuda-municipio" className="block mt-2 text-xs text-zinc-500">
            <strong className="text-red-600">No es el código postal.</strong> El
            de Vera, por ejemplo, es <code className="font-mono">04100</code> y
            no 04620. Lo ves al final de la URL de su página en aemet.es
            (<code className="font-mono">…-id04100</code>).
          </span>
          {!municipioValido && (
            <span className="block mt-2 text-xs font-semibold text-red-600">
              Tiene que ser un código de cinco dígitos.
            </span>
          )}
        </label>

        {/* Comprobación en vivo: dice si AEMET reconoce el municipio. */}
        <EstadoTiempo />

        <p className="text-xs text-zinc-500">
          Hace falta una clave de AEMET en la variable{' '}
          la predicción de Open-Meteo, que no necesita clave. Sin conexión, la cabecera
          sale sólo con la fecha, sin dar error.
        </p>
      </section>

      <footer className="flex items-center justify-between gap-3">
        <button
          onClick={() => cambiar(AJUSTES_POR_DEFECTO)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Valores por defecto
        </button>

        <div className="flex items-center gap-3">
          {estado === 'guardado' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
              <Check className="w-4 h-4" /> Guardado
            </span>
          )}
          {estado === 'error' && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-red-600">
              <AlertCircle className="w-4 h-4" /> {mensaje}
            </span>
          )}
          <button
            onClick={guardar}
            disabled={estado === 'guardando' || !municipioValido}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-extrabold uppercase tracking-wide hover:bg-brand-700 disabled:opacity-50"
          >
            {estado === 'guardando' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Guardar
          </button>
        </div>
      </footer>

      <p className="text-sm text-zinc-500">
        Los cambios se aplican en toda la web en menos de un minuto, sin esperar
        a un despliegue.
      </p>
    </div>
  );
};

/**
 * Qué contesta AEMET ahora mismo.
 *
 * Sin esto, un código equivocado se traducía en una cabecera sin tiempo y en
 * nada más: ni error, ni pista de dónde estaba el fallo. Aquí se ve al momento
 * si la clave llega y si el municipio existe.
 */
const EstadoTiempo: React.FC = () => {
  const [estado, setEstado] = useState<
    { cargando: true } | { cargando: false; datos: Record<string, any> }
  >({ cargando: true });

  const comprobar = useCallback(async () => {
    setEstado({ cargando: true });
    try {
      // Con parámetro variable para saltarse el CDN: si no, tras corregir un
      // código seguiría enseñando la respuesta antigua durante media hora.
      const r = await fetch(`/api/tiempo.json?cb=${Date.now()}`);
      setEstado({ cargando: false, datos: await r.json() });
    } catch (error) {
      setEstado({ cargando: false, datos: { motivo: 'red', detalle: (error as Error).message } });
    }
  }, []);

  useEffect(() => {
    comprobar();
  }, [comprobar]);

  const EXPLICACIONES: Record<string, string> = {
    'sin-clave':
      'No se pudo consultar la predicción. Open-Meteo no necesita clave, así que suele ser un corte de red puntual: vuelve a probar en un minuto.',
    'aemet-rechaza':
      'AEMET rechaza la clave. Suele ser que falta confirmar el correo con el que se activa.',
    'aemet-sin-datos':
      'AEMET no reconoce ese municipio. Comprueba que sea el código INE y no el postal.',
    'aemet-caido': 'AEMET no responde ahora mismo. Suele arreglarse solo.',
    red: 'No se pudo consultar.',
  };

  return (
    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900 px-4 py-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-wide text-zinc-500">
          Qué responde AEMET
        </span>
        <button
          onClick={comprobar}
          className="text-xs font-semibold text-brand-600 hover:underline"
        >
          Comprobar
        </button>
      </div>

      <div className="mt-2">
        {estado.cargando ? (
          <span className="inline-flex items-center gap-2 text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Consultando…
          </span>
        ) : estado.datos.tiempo ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600">
            <Check className="w-4 h-4" />
            {estado.datos.tiempo.municipio}: {estado.datos.tiempo.maxima}° /{' '}
            {estado.datos.tiempo.minima}° · {estado.datos.tiempo.cielo}
          </span>
        ) : (
          <span className="inline-flex items-start gap-1.5 font-medium text-red-600">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {EXPLICACIONES[estado.datos.motivo] ?? 'No hay predicción.'}
              {estado.datos.detalle && (
                <span className="block mt-0.5 font-mono text-[11px] text-zinc-500">
                  {estado.datos.detalle}
                </span>
              )}
            </span>
          </span>
        )}
      </div>
    </div>
  );
};

/**
 * Un campo de texto con su cuenta de caracteres.
 *
 * Enseña cuánto queda porque los tres ajustes que lo usan tienen tope y el
 * servidor rechaza lo que se pase: sin el contador, el editor escribiría un
 * párrafo entero y sólo se enteraría al guardar.
 */
const CampoTexto: React.FC<{
  etiqueta: string;
  ayuda: string;
  valor: string;
  maximo: number;
  lineas?: number;
  onChange: (v: string) => void;
}> = ({ etiqueta, ayuda, valor, maximo, lineas, onChange }) => {
  const pasado = valor.length > maximo;
  const comun =
    'w-full rounded-lg border px-3 py-2 text-sm bg-white dark:bg-zinc-900 ' +
    (pasado
      ? 'border-red-500 text-red-700 dark:text-red-400'
      : 'border-zinc-300 dark:border-zinc-700');

  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3 text-xs font-bold uppercase tracking-wide text-zinc-500 mb-1.5">
        {etiqueta}
        <span className={`font-mono tabular-nums ${pasado ? 'text-red-600' : 'text-zinc-400'}`}>
          {valor.length}/{maximo}
        </span>
      </span>
      {lineas ? (
        <textarea
          rows={lineas}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          className={comun + ' leading-relaxed resize-y'}
        />
      ) : (
        <input type="text" value={valor} onChange={(e) => onChange(e.target.value)} className={comun} />
      )}
      <span className="mt-1 block text-xs text-zinc-500">{ayuda}</span>
    </label>
  );
};

const Deslizador: React.FC<{
  etiqueta: string;
  valor: number;
  limites: { minimo: number; maximo: number };
  onChange: (v: number) => void;
}> = ({ etiqueta, valor, limites, onChange }) => (
  <label className="block">
    <span className="flex items-baseline justify-between text-xs font-bold uppercase tracking-wide text-zinc-500 mb-2">
      {etiqueta}
      <span className="font-mono text-sm text-zinc-900 dark:text-zinc-100 tabular-nums">
        {valor} px
      </span>
    </span>
    <input
      type="range"
      min={limites.minimo}
      max={limites.maximo}
      step={2}
      value={valor}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-brand-600"
    />
  </label>
);
