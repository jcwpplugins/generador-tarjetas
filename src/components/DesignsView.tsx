import { useMemo } from 'react';
import { LayoutGrid, Plus, Trash2, Pencil } from 'lucide-react';
import type { DesignRecord } from '../domain/designs';
import { prepareDocument } from '../domain/document';
import { PagePreview } from './PagePreview';

function formatDate(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return '—';
  return new Date(time).toLocaleString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function DesignThumb({ design }: { design: DesignRecord }) {
  const prepared = useMemo(() => prepareDocument(design.config), [design.config]);
  const { widthMm, heightMm } = design.config.card;
  return (
    <span
      className="design-thumb"
      style={{ aspectRatio: `${widthMm} / ${heightMm}` }}
      aria-hidden="true"
    >
      <PagePreview
        prepared={prepared}
        pageIndex={0}
        showGuides={false}
        cardOnly
      />
    </span>
  );
}

export function DesignsView({
  designs,
  onCreate,
  onOpen,
  onDelete,
}: {
  designs: DesignRecord[];
  onCreate: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="designs-view">
      <div className="designs-head">
        <div>
          <h1 className="designs-title">Mis diseños</h1>
          <p className="designs-sub">
            {designs.length === 0
              ? 'Todavía no hay diseños guardados.'
              : `${designs.length} ${designs.length === 1 ? 'diseño guardado' : 'diseños guardados'} en este navegador.`}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onCreate}
          aria-label="Crear un nuevo diseño"
        >
          <Plus size={16} />
          <span>Nuevo diseño</span>
        </button>
      </div>

      {designs.length === 0 ? (
        <div className="designs-empty">
          <LayoutGrid size={28} />
          <p>
            Crea tu primer diseño para guardar el tamaño de tarjeta, la
            tipografía, las capas y el fondo.
          </p>
          <button type="button" className="btn btn-secondary" onClick={onCreate}>
            <Plus size={16} />
            <span>Crear diseño</span>
          </button>
        </div>
      ) : (
        <ul className="designs-grid" aria-label="Diseños guardados">
          {designs.map((design) => (
            <li key={design.id} className="design-card">
              <button
                type="button"
                className="design-open"
                onClick={() => onOpen(design.id)}
                aria-label={`Editar el diseño ${design.name}`}
              >
                <DesignThumb design={design} />
                <span className="design-name">{design.name}</span>
                <span className="design-meta">
                  {design.config.card.widthMm} × {design.config.card.heightMm} mm
                </span>
                <span className="design-meta">
                  Editado el {formatDate(design.updatedAt)}
                </span>
                {design.imageOmitted ? (
                  <span className="design-warn">
                    Sin imagen de fondo guardada
                  </span>
                ) : null}
                <span className="design-cta">
                  <Pencil size={13} /> Editar
                </span>
              </button>
              <button
                type="button"
                className="icon-button design-delete"
                onClick={() => onDelete(design.id)}
                aria-label={`Eliminar el diseño ${design.name}`}
                title="Eliminar diseño"
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
