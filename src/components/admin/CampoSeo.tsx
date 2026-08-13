import React from 'react';
import type { SeoMeta } from '../../lib/cms/types';
import { DOMINIO } from '../../data/legal';

/**
 * Metas de SEO, con vista previa de cómo queda en Google.
 *
 * La previsualización no es adorno: los límites de Google (unos 60 caracteres
 * de título y 155 de descripción) no se recuerdan de memoria, y sin verlos se
 * escriben metas que salen cortadas con puntos suspensivos.
 *
 * Los campos vacíos no son un problema: si no se rellenan, la página usa el
 * titular y la entradilla. Se muestra en gris lo que se usaría.
 */

const LIMITE_TITULO = 60;
const LIMITE_DESCRIPCION = 155;

interface Props {
  datos: SeoMeta & { canonical?: string | null };
  onChange: (patch: Record<string, unknown>) => void;
  urlPrevia: string;
  tituloPorDefecto: string;
  descripcionPorDefecto: string;
  conCanonical?: boolean;
}

export const CampoSeo: React.FC<Props> = ({
  datos,
  onChange,
  urlPrevia,
  tituloPorDefecto,
  descripcionPorDefecto,
  conCanonical,
}) => {
  const titulo = datos.metaTitulo || tituloPorDefecto || 'Sin título';
  const descripcion = datos.metaDescripcion || descripcionPorDefecto || '';

  return (
    <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
      <h3 className="text-xs font-black uppercase tracking-widest text-zinc-500">SEO</h3>

      {/* Cómo se vería en un resultado de búsqueda */}
      <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900 p-3 space-y-0.5">
        {/* El dominio, de la constante: la vista previa enseñaba otro distinto. */}
        <p className="text-[11px] text-zinc-500 truncate">{DOMINIO}{urlPrevia}</p>
        <p className="text-[15px] text-blue-700 dark:text-blue-400 leading-snug line-clamp-2">
          {recortar(titulo, LIMITE_TITULO)}
        </p>
        <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-snug line-clamp-2">
          {descripcion ? recortar(descripcion, LIMITE_DESCRIPCION) : 'Sin descripción.'}
        </p>
      </div>

      <CampoConContador
        etiqueta="Meta título"
        value={datos.metaTitulo ?? ''}
        onChange={(v) => onChange({ metaTitulo: v || null })}
        placeholder={tituloPorDefecto || 'Se usa el titular'}
        limite={LIMITE_TITULO}
      />

      <CampoConContador
        etiqueta="Meta descripción"
        value={datos.metaDescripcion ?? ''}
        onChange={(v) => onChange({ metaDescripcion: v || null })}
        placeholder={descripcionPorDefecto ? 'Se usa la entradilla' : 'Descripción para buscadores'}
        limite={LIMITE_DESCRIPCION}
        multilinea
      />

      <CampoConContador
        etiqueta="Imagen para compartir (URL)"
        value={datos.metaImagen ?? ''}
        onChange={(v) => onChange({ metaImagen: v || null })}
        placeholder="Se usa la imagen destacada"
      />

      {conCanonical && (
        <CampoConContador
          etiqueta="Canonical"
          value={datos.canonical ?? ''}
          onChange={(v) => onChange({ canonical: v || null })}
          placeholder="Sólo si el original está en otra web"
        />
      )}

      <label className="flex items-start gap-2 text-sm cursor-pointer">
        <input
          type="checkbox"
          checked={datos.noindex ?? false}
          onChange={(e) => onChange({ noindex: e.target.checked })}
          className="accent-brand-600 w-4 h-4 mt-0.5"
        />
        <span>
          No indexar
          <span className="block text-[11px] text-zinc-500">
            Se publica, pero se pide a Google que no la muestre.
          </span>
        </span>
      </label>
    </section>
  );
};

const CampoConContador: React.FC<{
  etiqueta: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  limite?: number;
  multilinea?: boolean;
}> = ({ etiqueta, value, onChange, placeholder, limite, multilinea }) => {
  const pasado = limite !== undefined && value.length > limite;

  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-[11px] font-bold uppercase tracking-wide text-zinc-500 mb-1">
        {etiqueta}
        {limite !== undefined && value.length > 0 && (
          <span className={`font-mono ${pasado ? 'text-amber-600' : 'text-zinc-400'}`}>
            {value.length}/{limite}
          </span>
        )}
      </span>

      {multilinea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className={`w-full text-sm rounded-lg border bg-transparent px-3 py-2 resize-y ${
            pasado ? 'border-amber-500' : 'border-zinc-300 dark:border-zinc-700'
          }`}
        />
      ) : (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full text-sm rounded-lg border bg-transparent px-3 py-2 ${
            pasado ? 'border-amber-500' : 'border-zinc-300 dark:border-zinc-700'
          }`}
        />
      )}

      {pasado && (
        <span className="block mt-1 text-[11px] text-amber-600">
          Google lo recortará. Se guarda igual.
        </span>
      )}
    </label>
  );
};

function recortar(texto: string, limite: number): string {
  return texto.length <= limite ? texto : `${texto.slice(0, limite - 1)}…`;
}
