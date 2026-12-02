import React, { useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Upload } from "lucide-react";
import { ApiError } from "../../lib/api";
import {
  uploadKnowledgeDocument,
  type KnowledgeDocType,
  type KnowledgeDocument,
} from "../../services/knowledge.service";
import { DOC_TYPE_LABELS, fileSizeLabel } from "./labels";
import { buttonPrimary, inputClass } from "./styles";

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED = /\.(pdf|docx|txt|md)$/i;

type Field = "file" | "title" | "sourceAgency" | "docType" | "publishedAt" | "sourceUrl";
type Errors = Partial<Record<Field, string>>;
const EMPTY = { title: "", sourceAgency: "", docType: "" as KnowledgeDocType | "", publishedAt: "", sourceUrl: "" };

/** Field messages from the server, e.g. { title: ["..."] }. */
function serverErrors(error: unknown): Errors {
  if (!(error instanceof ApiError) || error.status !== 400 || !error.details) return {};
  return Object.fromEntries(
    Object.entries(error.details as Record<string, unknown>).flatMap(([field, messages]) =>
      Array.isArray(messages) && messages[0] ? [[field, String(messages[0])]] : [],
    ),
  );
}

export const UploadForm: React.FC<{ onUploaded: (document: KnowledgeDocument) => void }> = ({ onUploaded }) => {
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [progress, setProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sending = progress !== null;

  const clearError = (field: Field) => setErrors((e) => ({ ...e, [field]: undefined }));

  const chooseFile = (chosen: File | null) => {
    setFile(chosen);
    if (chosen && !ALLOWED.test(chosen.name)) {
      setErrors((e) => ({ ...e, file: "PDF, DOCX, TXT, o MD lamang ang maaaring gamitin." }));
    } else if (chosen && chosen.size > MAX_BYTES) {
      setErrors((e) => ({ ...e, file: "Masyadong malaki ang dokumento. Hanggang 20 MB lamang." }));
    } else {
      clearError("file");
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const missing: Errors = {
      ...(!file && { file: "Pumili muna ng dokumento." }),
      ...(file && errors.file && { file: errors.file }),
      ...(fields.title.trim().length < 3 && { title: "Ilagay ang pamagat." }),
      ...(fields.sourceAgency.trim().length < 2 && { sourceAgency: "Ilagay ang ahensyang pinagmulan." }),
      ...(!fields.docType && { docType: "Piliin ang uri ng dokumento." }),
    };
    setErrors(missing);
    if (!file || !fields.docType || Object.keys(missing).length > 0) return;

    setProgress(0);
    try {
      const document = await uploadKnowledgeDocument({ ...fields, docType: fields.docType, file }, setProgress);
      toast.success("Natanggap ang dokumento. Pinoproseso na ito.");
      setFields(EMPTY);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      onUploaded(document);
    } catch (error) {
      setErrors(serverErrors(error));
      toast.error(error instanceof Error ? error.message : "Hindi naipadala ang dokumento. Subukan muli.");
    } finally {
      setProgress(null);
    }
  };

  const bind = (name: Exclude<Field, "file">) => ({
    id: `kaalaman-${name}`,
    value: fields[name],
    disabled: sending,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `kaalaman-${name}-mali` : undefined,
    className: inputClass,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setFields((f) => ({ ...f, [name]: e.target.value }));
      clearError(name);
    },
  });
  const labelled = (name: Exclude<Field, "file">, label: string, control: React.ReactNode, optional = false) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={`kaalaman-${name}`} className="font-display text-base font-extrabold text-uling">
        {label} {optional && <span className="font-body text-[15px] font-normal text-gabi">(hindi sapilitan)</span>}
      </label>
      {control}
      <FieldError id={`kaalaman-${name}-mali`} message={errors[name]} />
    </div>
  );

  return (
    <form
      noValidate
      onSubmit={(e) => void submit(e)}
      aria-labelledby="kaalaman-dagdag"
      className="flex flex-col gap-4 rounded-3xl border border-guhit bg-white p-5"
    >
      <div>
        <h2 id="kaalaman-dagdag" className="m-0 font-display text-[22px] font-black leading-tight text-uling">
          Magdagdag ng dokumento
        </h2>
        <p className="mt-0.5 text-[15px] text-gabi">
          Kusang babasahin at lilinisin ang dokumento. Susuriin mo muna ito bago gamitin ni Maisy.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <input
          ref={fileRef}
          id="kaalaman-file"
          type="file"
          accept=".pdf,.docx,.txt,.md"
          disabled={sending}
          aria-invalid={errors.file ? true : undefined}
          aria-describedby="kaalaman-file-mali"
          onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
          className="peer sr-only"
        />
        <label
          htmlFor="kaalaman-file"
          className="flex min-h-20 cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-guhit-strong bg-ulap px-4 py-3 hover:bg-palay-soft peer-focus-visible:ring-[3px] peer-focus-visible:ring-mais peer-disabled:opacity-60"
        >
          <FileText aria-hidden="true" className="h-8 w-8 shrink-0 text-palay" />
          <span className="min-w-0">
            <strong className="block break-words font-display text-base font-black text-uling">
              {file ? file.name : "Pumili ng dokumento"}
            </strong>
            <span className="text-[15px] text-gabi">
              {file ? `${fileSizeLabel(file.size)} · Pindutin para palitan` : "PDF, DOCX, TXT, o MD. Hanggang 20 MB."}
            </span>
          </span>
        </label>
        <FieldError id="kaalaman-file-mali" message={errors.file} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {labelled("title", "Pamagat", <input {...bind("title")} type="text" maxLength={255} />)}
        {labelled(
          "sourceAgency",
          "Ahensyang pinagmulan",
          <input {...bind("sourceAgency")} type="text" maxLength={255} placeholder="Kagawaran ng Pagsasaka" />,
        )}
        {labelled(
          "docType",
          "Uri ng dokumento",
          <select {...bind("docType")}>
            <option value="">Pumili</option>
            {Object.entries(DOC_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>,
        )}
        {labelled("publishedAt", "Petsa ng paglathala", <input {...bind("publishedAt")} type="date" />, true)}
        <div className="md:col-span-2">
          {labelled(
            "sourceUrl",
            "Pahina sa internet na pinagkunan",
            <input {...bind("sourceUrl")} type="url" maxLength={500} placeholder="https://" />,
            true,
          )}
        </div>
      </div>

      <button type="submit" disabled={sending} className={`${buttonPrimary} w-full sm:w-auto sm:self-start`}>
        <Upload aria-hidden="true" className="h-5 w-5" />
        {!sending ? "Ipadala ang dokumento" : progress < 100 ? `Ipinapadala… ${progress}%` : "Sinusuri ang dokumento…"}
      </button>
    </form>
  );
};

const FieldError: React.FC<{ id: string; message?: string }> = ({ id, message }) => (
  <p id={id} aria-live="polite" className={message ? "m-0 text-[15px] font-bold text-pula-dark" : "sr-only"}>
    {message}
  </p>
);
