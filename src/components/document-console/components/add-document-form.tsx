import { Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { ActionButton } from "./action-button";
import { LanguageSelect } from "./language-select";

type AddDocumentFormProps = {
  isUploading: boolean;
  onUpload: (file: File | null, language: string) => Promise<boolean>;
};

export function AddDocumentForm({ isUploading, onUpload }: AddDocumentFormProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [language, setLanguage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const succeeded = await onUpload(selectedFile, language);
    if (succeeded) {
      setSelectedFile(null);
      setLanguage("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  return (
    <form
      className="flex flex-col gap-5 border border-[#d8d4c6] bg-white p-5"
      onSubmit={handleSubmit}
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center bg-[#dce8df] text-[#315243]">
          <Upload aria-hidden="true" className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-[#1d2721]">Add document</h2>
          <p className="text-sm text-[#677064]">PDF, TXT, Markdown</p>
        </div>
      </div>

      <label className="flex flex-col gap-2 text-sm font-medium text-[#34372f]">
        File
        <input
          ref={fileInputRef}
          className="block w-full border border-[#c9c3b2] bg-[#fbfaf7] px-3 py-2 text-sm file:mr-3 file:border-0 file:bg-[#315243] file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
          type="file"
          accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown"
          onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
        />
      </label>

      <label className="flex flex-col gap-2 text-sm font-medium text-[#34372f]">
        Language
        <LanguageSelect
          className="h-10 border border-[#c9c3b2] bg-[#fbfaf7] px-3 text-sm outline-none transition focus:border-[#315243]"
          value={language}
          onChange={setLanguage}
          placeholderLabel="Not specified"
        />
      </label>

      <ActionButton
        type="submit"
        className="inline-flex h-11 items-center justify-center gap-2 bg-[#315243] px-4 text-sm font-semibold text-white transition hover:bg-[#263f35] disabled:cursor-not-allowed disabled:bg-[#95a397]"
        loading={isUploading}
        disabled={isUploading}
        icon={<Upload aria-hidden="true" className="h-4 w-4" />}
      >
        Index document
      </ActionButton>
    </form>
  );
}
