import React, { useCallback } from 'react';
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
import { CharacterCount } from '@tiptap/extensions';
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough, Highlighter,
  Superscript as SuperIcon, Subscript as SubIcon, Code2, RemoveFormatting,
  Heading2, Heading3, Heading4, Pilcrow,
  List, ListOrdered, Quote, Minus,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  // `Youtube` ya no existe: lucide retiró los iconos de marca en la versión 1.
  Link2, Link2Off, Image as ImageIcon, Table as TableIcon, MonitorPlay,
  Undo2, Redo2, Rows3, Columns3, Trash2, Heading1,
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
}

export const EditorVisual: React.FC<Props> = ({ value, onChange }) => {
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

  const ponerImagen = useCallback(() => {
    if (!editor) return;
    const url = window.prompt('URL de la imagen');
    if (!url) return;
    const alt = window.prompt('Texto alternativo (describe la foto para quien no la ve)') ?? '';
    editor.chain().focus().setImage({ src: url, alt }).run();
  }, [editor]);

  const ponerVideo = useCallback(() => {
    if (!editor) return;
    const url = window.prompt('Dirección del vídeo de YouTube');
    if (!url) return;
    editor.commands.setYoutubeVideo({ src: url });
  }, [editor]);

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

  return (
    <div className="rounded-lg border border-zinc-300 dark:border-zinc-700 overflow-hidden">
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
        <Boton editor={editor} accion={ponerImagen} titulo="Insertar imagen por URL">
          <ImageIcon className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={ponerVideo} titulo="Insertar vídeo de YouTube">
          <MonitorPlay className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={ponerTabla} activo="table" titulo="Insertar tabla">
          <TableIcon className="w-4 h-4" />
        </Boton>

        <div className="ml-auto flex items-center gap-0.5">
          <Boton editor={editor} accion={() => editor.chain().focus().undo().run()} titulo="Deshacer">
            <Undo2 className="w-4 h-4" />
          </Boton>
          <Boton editor={editor} accion={() => editor.chain().focus().redo().run()} titulo="Rehacer">
            <Redo2 className="w-4 h-4" />
          </Boton>
        </div>
      </div>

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

      <EditorContent editor={editor} />

      <div className="flex items-center justify-between gap-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5 text-[11px] text-zinc-500">
        <span>
          <strong className="text-zinc-700 dark:text-zinc-300 tabular-nums">{palabras}</strong>{' '}
          {palabras === 1 ? 'palabra' : 'palabras'} ·{' '}
          <span className="tabular-nums">{caracteres}</span> caracteres
        </span>
        {/* Ritmo de lectura habitual en prensa: 200 palabras por minuto. */}
        <span>{Math.max(1, Math.round(palabras / 200))} min de lectura</span>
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
