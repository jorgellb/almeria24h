import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import Youtube from '@tiptap/extension-youtube';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { TipografiaEspanola } from './tipografia';
import { useBorrador } from './borrador';
import type { PiezaElegible } from '../../lib/cms/types';
import { ModalMedios } from './ArchivoMedios';
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough, Highlighter,
  Superscript as SuperIcon, Subscript as SubIcon, Code2, RemoveFormatting,
  Heading2, Heading3, Heading4, Pilcrow,
  List, ListOrdered, Quote, Minus,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  // `Youtube` ya no existe: lucide retiró los iconos de marca en la versión 1.
  Link2, Link2Off, Image as ImageIcon, Table as TableIcon, MonitorPlay,
  Undo2, Redo2, Rows3, Columns3, Trash2, Heading1,
  Maximize2, Minimize2, Code, Newspaper, Search, X, RotateCcw,
} from 'lucide-react';

/**
 * Editor visual del cuerpo de una entrada.
 *
 * Se usa Tiptap (sobre ProseMirror) y no `document.execCommand`, que está
 * obsoleto y genera HTML sucio e inconsistente entre navegadores. Tiptap
 * trabaja sobre un modelo de documento, así que lo que sale siempre está bien
 * formado — importante porque ese HTML acaba publicado.
 *
 * Aun así, el servidor vuelve a sanear al guardar: el editor es comodidad,
 * no seguridad. Todo lo que se añada aquí tiene que estar además en la lista
 * blanca de lib/cms/sanitize.ts, o se borrará al guardar sin decir nada.
 */

interface Props {
  value: string;
  onChange: (html: string) => void;
  /**
   * Identifica la entrada para guardar su borrador. Con la misma clave para
   * todas, el texto de una se ofrecería al abrir otra.
   */
  borradorClave?: string;
}

export const EditorVisual: React.FC<Props> = ({ value, onChange, borradorClave = 'nueva' }) => {
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  const [verHtml, setVerHtml] = useState(false);
  const [htmlCrudo, setHtmlCrudo] = useState('');
  const [buscador, setBuscador] = useState(false);
  const [selectorMedios, setSelectorMedios] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // Sólo h2, h3 y h4: el h1 es el titular de la página, no del cuerpo.
        heading: { levels: [2, 3, 4] },
        /*
          StarterKit ya trae su propio Link, y añadir otro dispara un aviso de
          extensión duplicada. Se desactiva el suyo porque el de abajo lleva
          la configuración de seguridad que interesa.
        */
        link: false,
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      Image.configure({ inline: false }),
      TableKit.configure({
        table: { resizable: true },
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Highlight,
      Subscript,
      Superscript,
      Youtube.configure({
        /*
          Dominio sin cookies de seguimiento, que es el único que admite el
          saneado del servidor. Con el dominio normal, YouTube deja cookies de
          terceros en cuanto carga y la web pasaría a necesitar banner.
        */
        nocookie: true,
        controls: true,
        width: 640,
        height: 360,
      }),
      CharacterCount,
      Placeholder.configure({
        placeholder: 'Escribe aquí la noticia. Con ## al principio de línea sale un titular de sección, con > una cita, y con - una lista.',
      }),
      TipografiaEspanola,
    ],
    content: value,
    immediatelyRender: false, // se renderiza en cliente; evita descuadres
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    editorProps: {
      attributes: {
        class:
          'prose-editor min-h-[320px] px-4 py-3 focus:outline-none text-[17px] leading-relaxed',
      },
    },
  });

  const ponerEnlace = useCallback(() => {
    if (!editor) return;
    const actual = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Dirección del enlace', actual ?? 'https://');
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  }, [editor]);

  /*
    Insertar imagen abre el archivo de medios.

    Antes eran dos `window.prompt` seguidos pidiendo una URL y un texto
    alternativo a pelo. Eso obligaba a tener la dirección apuntada en otro sitio
    y, en la práctica, a dejar el alt en blanco: nadie escribe una descripción
    en un diálogo del navegador. Eligiendo del archivo, el alt viene ya escrito
    de la ficha de la imagen.
  */
  const ponerImagen = useCallback(() => setSelectorMedios(true), []);

  const insertarDelArchivo = useCallback(
    (elegidas: { url: string; alt: string | null }[]) => {
      setSelectorMedios(false);
      if (!editor) return;
      const cadena = editor.chain().focus();
      for (const m of elegidas) cadena.setImage({ src: m.url, alt: m.alt ?? '' });
      cadena.run();
    },
    [editor]
  );

  const ponerVideo = useCallback(() => {
    if (!editor) return;
    const url = window.prompt('Dirección del vídeo de YouTube');
    if (!url) return;
    editor.commands.setYoutubeVideo({ src: url });
  }, [editor]);

  const borrador = useBorrador(borradorClave, value);

  /*
    Pantalla completa sin API del navegador: basta con sacar el editor del
    flujo y cubrir la ventana. La del navegador esconde la barra de direcciones
    y algunos teclados de portátil salen de ella con Escape, que es justo la
    tecla que uno pulsa para cerrar un diálogo del editor.
  */
  useEffect(() => {
    if (!pantallaCompleta) return;
    const alPulsar = (e: KeyboardEvent) => e.key === 'Escape' && setPantallaCompleta(false);
    window.addEventListener('keydown', alPulsar);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', alPulsar);
      document.body.style.overflow = '';
    };
  }, [pantallaCompleta]);

  const ponerTabla = useCallback(() => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
      .run();
  }, [editor]);

  if (!editor) {
    return (
      <div className="rounded-lg border border-zinc-300 dark:border-zinc-700 min-h-[380px] flex items-center justify-center text-sm text-zinc-500">
        Cargando el editor…
      </div>
    );
  }

  const enTabla = editor.isActive('table');
  const palabras = editor.storage.characterCount?.words?.() ?? 0;
  const caracteres = editor.storage.characterCount?.characters?.() ?? 0;
  /* 200 palabras por minuto es el ritmo con que se cuenta en prensa. */
  const minutos = Math.max(1, Math.round(palabras / 200));

  return (
    <div
      className={
        pantallaCompleta
          ? 'fixed inset-0 z-50 flex flex-col bg-white dark:bg-zinc-950'
          : 'rounded-lg border border-zinc-300 dark:border-zinc-700 overflow-hidden'
      }
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 py-1.5">
        <Boton editor={editor} accion={() => editor.chain().focus().toggleBold().run()} activo="bold" titulo="Negrita">
          <Bold className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleItalic().run()} activo="italic" titulo="Cursiva">
          <Italic className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleUnderline().run()} activo="underline" titulo="Subrayado">
          <UnderlineIcon className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleStrike().run()} activo="strike" titulo="Tachado">
          <Strikethrough className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleHighlight().run()} activo="highlight" titulo="Resaltar">
          <Highlighter className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleSuperscript().run()} activo="superscript" titulo="Superíndice">
          <SuperIcon className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleSubscript().run()} activo="subscript" titulo="Subíndice">
          <SubIcon className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleCode().run()} activo="code" titulo="Código">
          <Code2 className="w-4 h-4" />
        </Boton>
        <Boton
          editor={editor}
          accion={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
          titulo="Quitar todo el formato"
        >
          <RemoveFormatting className="w-4 h-4" />
        </Boton>

        <Separador />

        <Boton editor={editor} accion={() => editor.chain().focus().setParagraph().run()} activo="paragraph" titulo="Párrafo normal">
          <Pilcrow className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} activo="heading" params={{ level: 2 }} titulo="Titular de sección">
          <Heading2 className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} activo="heading" params={{ level: 3 }} titulo="Subtitular">
          <Heading3 className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleHeading({ level: 4 }).run()} activo="heading" params={{ level: 4 }} titulo="Ladillo">
          <Heading4 className="w-4 h-4" />
        </Boton>

        <Separador />

        <Boton editor={editor} accion={() => editor.chain().focus().toggleBulletList().run()} activo="bulletList" titulo="Lista">
          <List className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleOrderedList().run()} activo="orderedList" titulo="Lista numerada">
          <ListOrdered className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleBlockquote().run()} activo="blockquote" titulo="Cita destacada">
          <Quote className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().setHorizontalRule().run()} titulo="Separador">
          <Minus className="w-4 h-4" />
        </Boton>

        <Separador />

        <Boton editor={editor} accion={() => editor.chain().focus().setTextAlign('left').run()} activo={{ textAlign: 'left' }} titulo="Alinear a la izquierda">
          <AlignLeft className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().setTextAlign('center').run()} activo={{ textAlign: 'center' }} titulo="Centrar">
          <AlignCenter className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().setTextAlign('right').run()} activo={{ textAlign: 'right' }} titulo="Alinear a la derecha">
          <AlignRight className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().setTextAlign('justify').run()} activo={{ textAlign: 'justify' }} titulo="Justificar">
          <AlignJustify className="w-4 h-4" />
        </Boton>

        <Separador />

        <Boton editor={editor} accion={ponerEnlace} activo="link" titulo="Insertar enlace">
          <Link2 className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().unsetLink().run()} titulo="Quitar enlace">
          <Link2Off className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={ponerImagen} titulo="Insertar imagen del archivo">
          <ImageIcon className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={ponerVideo} titulo="Insertar vídeo de YouTube">
          <MonitorPlay className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={ponerTabla} activo="table" titulo="Insertar tabla">
          <TableIcon className="w-4 h-4" />
        </Boton>
        {/*
          Enlazar a una pieza propia. Es lo que más se hace en un periódico al
          redactar —«como informamos ayer»— y hasta ahora exigía abrir otra
          pestaña, buscar la noticia y copiar su dirección a mano.
        */}
        <Boton editor={editor} accion={() => setBuscador(true)} titulo="Enlazar a una noticia nuestra">
          <Newspaper className="w-4 h-4" />
        </Boton>

        <div className="ml-auto flex items-center gap-0.5">
          <Boton
            editor={editor}
            accion={() => {
              setHtmlCrudo(editor.getHTML());
              setVerHtml((v) => !v);
            }}
            titulo="Ver y editar el HTML"
          >
            <Code className="w-4 h-4" />
          </Boton>
          <Boton
            editor={editor}
            accion={() => setPantallaCompleta((v) => !v)}
            titulo={pantallaCompleta ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {pantallaCompleta ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </Boton>
          <Separador />
          <Boton editor={editor} accion={() => editor.chain().focus().undo().run()} titulo="Deshacer">
            <Undo2 className="w-4 h-4" />
          </Boton>
          <Boton editor={editor} accion={() => editor.chain().focus().redo().run()} titulo="Rehacer">
            <Redo2 className="w-4 h-4" />
          </Boton>
        </div>
      </div>

      {/* ── Copia recuperada ─────────────────────────────────── */}
      {borrador.recuperable && (
        <div className="flex flex-wrap items-center gap-3 border-b border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800/50 px-3 py-2 text-sm">
          <RotateCcw className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <span className="text-amber-900 dark:text-amber-200">
            Hay una copia sin guardar de {haceCuanto(borrador.recuperable.cuando)}.
          </span>
          <button
            type="button"
            onClick={() => {
              editor.commands.setContent(borrador.recuperable!.html);
              onChange(borrador.recuperable!.html);
              borrador.olvidar();
            }}
            className="font-bold text-amber-900 dark:text-amber-200 underline"
          >
            recuperarla
          </button>
          <button
            type="button"
            onClick={borrador.descartar}
            className="text-amber-800/70 dark:text-amber-300/70 hover:underline"
          >
            descartar
          </button>
        </div>
      )}

      {/* ── Archivo de medios ────────────────────────────────── */}
      {selectorMedios && (
        <ModalMedios
          titulo="Insertar imagen"
          soloClase="imagen"
          multiple
          onElegir={insertarDelArchivo}
          onCerrar={() => setSelectorMedios(false)}
        />
      )}

      {/* ── Buscador de noticias propias ─────────────────────── */}
      {buscador && (
        <BuscadorDeNoticias
          onCerrar={() => setBuscador(false)}
          onElegir={(pieza) => {
            // Las dos viven en /entrada/: /noticia/ ya sólo redirige.
            const href = `/entrada/${pieza.slug}`;
            const cadena = editor.chain().focus();
            /*
              Con texto seleccionado se enlaza lo seleccionado; sin nada
              seleccionado se inserta el titular ya enlazado, que es lo que
              hace falta para un «como contamos el martes».
            */
            if (editor.state.selection.empty) {
              cadena.insertContent(`<a href="${href}">${pieza.titulo}</a>`).run();
            } else {
              cadena.extendMarkRange('link').setLink({ href }).run();
            }
            setBuscador(false);
          }}
        />
      )}

      {/* ── HTML a la vista ──────────────────────────────────── */}
      {verHtml && (
        <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
            HTML del cuerpo. Al aplicar se sustituye todo lo escrito.
          </p>
          <textarea
            value={htmlCrudo}
            onChange={(e) => setHtmlCrudo(e.target.value)}
            spellCheck={false}
            className="w-full h-48 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 font-mono text-xs"
          />
          <div className="mt-2 flex gap-3 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                editor.commands.setContent(htmlCrudo);
                onChange(editor.getHTML());
                setVerHtml(false);
              }}
              className="text-brand-600"
            >
              aplicar
            </button>
            <button type="button" onClick={() => setVerHtml(false)} className="text-zinc-500">
              cancelar
            </button>
          </div>
        </div>
      )}

      {/*
        Los controles de tabla sólo aparecen con el cursor dentro de una. Diez
        botones más siempre visibles ensuciarían la barra para algo que se usa
        en una de cada veinte noticias.
      */}
      {enTabla && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-zinc-200 dark:border-zinc-800 bg-brand-600/5 px-2 py-1.5">
          <span className="mr-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-brand-600">
            <TableIcon className="w-3.5 h-3.5" /> Tabla
          </span>

          <Boton editor={editor} accion={() => editor.chain().focus().addRowBefore().run()} titulo="Insertar fila encima">
            <Rows3 className="w-4 h-4" />
            <span className="text-[10px] font-bold">↑</span>
          </Boton>
          <Boton editor={editor} accion={() => editor.chain().focus().addRowAfter().run()} titulo="Insertar fila debajo">
            <Rows3 className="w-4 h-4" />
            <span className="text-[10px] font-bold">↓</span>
          </Boton>
          <Boton editor={editor} accion={() => editor.chain().focus().deleteRow().run()} titulo="Borrar fila">
            <Rows3 className="w-4 h-4" />
            <span className="text-[10px] font-bold">×</span>
          </Boton>

          <Separador />

          <Boton editor={editor} accion={() => editor.chain().focus().addColumnBefore().run()} titulo="Insertar columna a la izquierda">
            <Columns3 className="w-4 h-4" />
            <span className="text-[10px] font-bold">←</span>
          </Boton>
          <Boton editor={editor} accion={() => editor.chain().focus().addColumnAfter().run()} titulo="Insertar columna a la derecha">
            <Columns3 className="w-4 h-4" />
            <span className="text-[10px] font-bold">→</span>
          </Boton>
          <Boton editor={editor} accion={() => editor.chain().focus().deleteColumn().run()} titulo="Borrar columna">
            <Columns3 className="w-4 h-4" />
            <span className="text-[10px] font-bold">×</span>
          </Boton>

          <Separador />

          <Boton editor={editor} accion={() => editor.chain().focus().toggleHeaderRow().run()} titulo="Fila de encabezado">
            <Heading1 className="w-4 h-4" />
          </Boton>
          <Boton editor={editor} accion={() => editor.chain().focus().mergeOrSplit().run()} titulo="Unir o separar celdas">
            <span className="text-[11px] font-bold px-0.5">⇹</span>
          </Boton>

          <button
            type="button"
            onClick={() => editor.chain().focus().deleteTable().run()}
            title="Borrar la tabla entera"
            className="ml-auto inline-flex items-center gap-1.5 px-2 py-1.5 rounded text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            <Trash2 className="w-4 h-4" /> Borrar tabla
          </button>
        </div>
      )}

      {/* En pantalla completa el texto se centra y respira, como al leerlo. */}
      <div className={pantallaCompleta ? 'flex-1 overflow-y-auto' : undefined}>
        <div className={pantallaCompleta ? 'max-w-3xl mx-auto py-8' : undefined}>
          <EditorContent editor={editor} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5 text-[11px] text-zinc-500">
        <span>
          <strong className="text-zinc-700 dark:text-zinc-300 tabular-nums">{palabras}</strong>{' '}
          {palabras === 1 ? 'palabra' : 'palabras'} ·{' '}
          <span className="tabular-nums">{caracteres}</span> caracteres
        </span>
        <span>{minutos} min de lectura</span>

        {/*
          Que se vea que hay copia. Sin esta línea, el guardado automático es
          un acto de fe: nadie confía en algo que no da señales.
        */}
        {borrador.guardadoEn && (
          <span className="ml-auto text-zinc-400">
            copia guardada en este navegador a las{' '}
            {new Date(borrador.guardadoEn).toLocaleTimeString('es-ES', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        )}
      </div>
    </div>
  );
};

const Separador = () => <span className="w-px h-5 bg-zinc-300 dark:bg-zinc-700 mx-1" />;

const Boton: React.FC<{
  editor: Editor;
  accion: () => void;
  /** Nombre del nodo o marca, o los atributos a comprobar (alineación). */
  activo?: string | Record<string, unknown>;
  params?: Record<string, unknown>;
  titulo: string;
  children: React.ReactNode;
}> = ({ editor, accion, activo, params, titulo, children }) => {
  const esActivo = !activo
    ? false
    : typeof activo === 'string'
      ? editor.isActive(activo, params)
      : editor.isActive(activo);

  return (
    <button
      type="button"
      onClick={accion}
      title={titulo}
      aria-label={titulo}
      aria-pressed={esActivo}
      className={`inline-flex items-center gap-0.5 p-1.5 rounded transition-colors ${
        esActivo
          ? 'bg-brand-600 text-white'
          : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
      }`}
    >
      {children}
    </button>
  );
};

/* ---------------------------------------------------------------- */

/** «hace 4 minutos», para el aviso de copia recuperable. */
function haceCuanto(cuando: number): string {
  const minutos = Math.round((Date.now() - cuando) / 60000);
  if (minutos < 1) return 'hace unos segundos';
  if (minutos < 60) return `hace ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
  const dias = Math.round(horas / 24);
  return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

/**
 * Buscar una pieza del propio diario para enlazarla.
 *
 * Pide la lista una sola vez y filtra en el navegador: son ochenta y pico
 * titulares, así que una consulta por tecleo sería gasto sin ninguna mejora
 * perceptible.
 */
const BuscadorDeNoticias: React.FC<{
  onElegir: (pieza: PiezaElegible) => void;
  onCerrar: () => void;
}> = ({ onElegir, onCerrar }) => {
  const [piezas, setPiezas] = useState<PiezaElegible[]>([]);
  const [termino, setTermino] = useState('');
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    fetch('/api/admin/noticias')
      .then((r) => r.json())
      .then((d) => setPiezas(Array.isArray(d) ? d : (d.piezas ?? d.noticias ?? [])))
      .catch(() => setPiezas([]))
      .finally(() => setCargando(false));
  }, []);

  const encontradas = useMemo(() => {
    const t = termino
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    const limpio = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const lista = t
      ? piezas.filter((p) => limpio(p.titulo).includes(t) || limpio(p.seccion ?? '').includes(t))
      : piezas;
    return lista.slice(0, 12);
  }, [piezas, termino]);

  return (
    <div className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3">
      <div className="flex items-center gap-2">
        <Search className="w-4 h-4 text-zinc-400 shrink-0" />
        <input
          // El buscador se abre a petición: quien lo abre va a escribir.
          // oxlint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          value={termino}
          onChange={(e) => setTermino(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && onCerrar()}
          placeholder="Busca una noticia por titular o sección…"
          className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
        />
        <button type="button" onClick={onCerrar} aria-label="Cerrar el buscador" className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>

      <ul className="mt-2 max-h-56 overflow-y-auto">
        {cargando && <li className="py-3 text-sm text-zinc-500">Cargando el archivo…</li>}
        {!cargando && encontradas.length === 0 && (
          <li className="py-3 text-sm text-zinc-500">Ninguna pieza coincide.</li>
        )}
        {encontradas.map((pieza) => (
          <li key={`${pieza.tipo}-${pieza.slug}`}>
            <button
              type="button"
              onClick={() => onElegir(pieza)}
              className="w-full border-b border-zinc-200 dark:border-zinc-800 py-2 text-left last:border-0 hover:text-brand-600"
            >
              <span className="block text-sm font-medium leading-snug">{pieza.titulo}</span>
              <span className="block text-[11px] text-zinc-500">
                {pieza.tipo === 'entrada' ? 'Entrada propia' : pieza.seccion}
                {pieza.fecha ? ` · ${new Date(pieza.fecha).toLocaleDateString('es-ES')}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
