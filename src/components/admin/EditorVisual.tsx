import React, { useCallback } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import {
  Bold, Italic, Heading2, Heading3, List, ListOrdered,
  Quote, Link2, Link2Off, Image as ImageIcon, Undo2, Redo2, Minus,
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
 * no seguridad.
 */

interface Props {
  value: string;
  onChange: (html: string) => void;
}

export const EditorVisual: React.FC<Props> = ({ value, onChange }) => {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // Sólo h2 y h3: el h1 es el titular de la página, no del cuerpo.
        heading: { levels: [2, 3] },
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      Image.configure({ inline: false }),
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
    editor.chain().focus().setImage({ src: url }).run();
  }, [editor]);

  if (!editor) {
    return (
      <div className="rounded-lg border border-zinc-300 dark:border-zinc-700 min-h-[380px] flex items-center justify-center text-sm text-zinc-500">
        Cargando el editor…
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-zinc-300 dark:border-zinc-700 overflow-hidden">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 py-1.5">
        <Boton editor={editor} accion={() => editor.chain().focus().toggleBold().run()} activo="bold" titulo="Negrita">
          <Bold className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleItalic().run()} activo="italic" titulo="Cursiva">
          <Italic className="w-4 h-4" />
        </Boton>

        <Separador />

        <Boton editor={editor} accion={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} activo="heading" params={{ level: 2 }} titulo="Titular de sección">
          <Heading2 className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} activo="heading" params={{ level: 3 }} titulo="Subtitular">
          <Heading3 className="w-4 h-4" />
        </Boton>

        <Separador />

        <Boton editor={editor} accion={() => editor.chain().focus().toggleBulletList().run()} activo="bulletList" titulo="Lista">
          <List className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleOrderedList().run()} activo="orderedList" titulo="Lista numerada">
          <ListOrdered className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().toggleBlockquote().run()} activo="blockquote" titulo="Cita">
          <Quote className="w-4 h-4" />
        </Boton>
        <Boton editor={editor} accion={() => editor.chain().focus().setHorizontalRule().run()} titulo="Separador">
          <Minus className="w-4 h-4" />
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

        <div className="ml-auto flex items-center gap-0.5">
          <Boton editor={editor} accion={() => editor.chain().focus().undo().run()} titulo="Deshacer">
            <Undo2 className="w-4 h-4" />
          </Boton>
          <Boton editor={editor} accion={() => editor.chain().focus().redo().run()} titulo="Rehacer">
            <Redo2 className="w-4 h-4" />
          </Boton>
        </div>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
};

const Separador = () => <span className="w-px h-5 bg-zinc-300 dark:bg-zinc-700 mx-1" />;

const Boton: React.FC<{
  editor: Editor;
  accion: () => void;
  activo?: string;
  params?: Record<string, unknown>;
  titulo: string;
  children: React.ReactNode;
}> = ({ editor, accion, activo, params, titulo, children }) => {
  const esActivo = activo ? editor.isActive(activo, params) : false;
  return (
    <button
      type="button"
      onClick={accion}
      title={titulo}
      aria-label={titulo}
      aria-pressed={esActivo}
      className={`p-1.5 rounded transition-colors ${
        esActivo
          ? 'bg-brand-600 text-white'
          : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
      }`}
    >
      {children}
    </button>
  );
};
