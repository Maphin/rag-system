import { Plus } from "lucide-react";
import type { FormEvent } from "react";

import type { EvaluationFormState } from "../hooks/use-evaluation";
import type { DocumentSummary } from "../types";
import { ActionButton } from "./action-button";

const FIELD_CLASS =
  "border border-[#c9c3b2] bg-[#fbfaf7] px-3 text-sm outline-none transition focus:border-[#315243]";

type EvaluationCaseFormProps = {
  form: EvaluationFormState;
  documents: DocumentSummary[];
  isCreating: boolean;
  onSubmit: () => void;
};

export function EvaluationCaseForm({
  form,
  documents,
  isCreating,
  onSubmit,
}: EvaluationCaseFormProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form
      className="flex flex-col gap-4 border-b border-[#ece8dc] px-5 py-4 lg:border-b-0 lg:border-r"
      onSubmit={handleSubmit}
    >
      <h3 className="text-sm font-semibold text-[#1d2721]">
        Add benchmark case
      </h3>
      <textarea
        className={`min-h-24 px-3 py-3 leading-6 ${FIELD_CLASS}`}
        value={form.question}
        onChange={(event) => form.setQuestion(event.target.value)}
        placeholder="Question with a known expected source"
      />
      <textarea
        className={`min-h-24 px-3 py-3 leading-6 ${FIELD_CLASS}`}
        value={form.expectedAnswer}
        onChange={(event) => form.setExpectedAnswer(event.target.value)}
        placeholder="Optional reference answer for answer correctness scoring"
      />
      <select
        className={`h-11 ${FIELD_CLASS}`}
        value={form.expectedDocumentId}
        onChange={(event) => form.setExpectedDocumentId(event.target.value)}
      >
        <option value="">Expected document</option>
        {documents.map((document) => (
          <option key={document.id} value={document.id}>
            {document.title}
          </option>
        ))}
      </select>
      <input
        className={`h-11 ${FIELD_CLASS}`}
        value={form.expectedChunkIds}
        onChange={(event) => form.setExpectedChunkIds(event.target.value)}
        placeholder="Optional expected chunk IDs, comma-separated"
      />
      <ActionButton
        type="submit"
        className="inline-flex h-11 items-center justify-center gap-2 bg-[#315243] px-4 text-sm font-semibold text-white transition hover:bg-[#263f35] disabled:cursor-not-allowed disabled:bg-[#95a397]"
        loading={isCreating}
        disabled={isCreating}
        icon={<Plus aria-hidden="true" className="h-4 w-4" />}
      >
        Add case
      </ActionButton>
    </form>
  );
}
