import { Bot, Sparkles } from "lucide-react";
import type { FormEvent, ReactNode } from "react";

import type { AnswerMeta, AnswerSource } from "../types";
import { formatPercent } from "../utils";
import { ActionButton } from "./action-button";
import { TopKInput } from "./top-k-input";

type GroundedAnswerSectionProps = {
  filtersSlot: ReactNode;
  question: string;
  onQuestionChange: (value: string) => void;
  topK: number;
  onTopKChange: (value: number) => void;
  isAsking: boolean;
  onSubmit: () => void;
  answer: string | null;
  sources: AnswerSource[];
  meta: AnswerMeta | null;
};

export function GroundedAnswerSection({
  filtersSlot,
  question,
  onQuestionChange,
  topK,
  onTopKChange,
  isAsking,
  onSubmit,
  answer,
  sources,
  meta,
}: GroundedAnswerSectionProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <section className="border border-[#d8d4c6] bg-white">
      {filtersSlot}

      <div className="flex items-center gap-3 border-b border-[#e4e0d3] px-5 py-4">
        <Bot aria-hidden="true" className="h-5 w-5 text-[#315243]" />
        <div>
          <h2 className="text-base font-semibold text-[#1d2721]">
            Grounded answer generation
          </h2>
          <p className="text-sm text-[#677064]">
            Retrieve relevant chunks, then answer only from that context.
          </p>
        </div>
      </div>

      <form className="grid gap-3 px-5 py-4" onSubmit={handleSubmit}>
        <textarea
          className="min-h-24 border border-[#c9c3b2] bg-[#fbfaf7] px-3 py-3 text-sm leading-6 outline-none transition focus:border-[#315243]"
          value={question}
          onChange={(event) => onQuestionChange(event.target.value)}
          placeholder="Ask a question that should be answered from indexed documents"
        />
        <div className="grid gap-3 md:grid-cols-[110px_auto_1fr] md:items-center">
          <TopKInput
            className="h-11 border border-[#c9c3b2] bg-[#fbfaf7] px-3 text-sm outline-none transition focus:border-[#315243]"
            value={topK}
            onChange={onTopKChange}
            ariaLabel="Answer top K"
          />
          <ActionButton
            type="submit"
            className="inline-flex h-11 items-center justify-center gap-2 bg-[#315243] px-4 text-sm font-semibold text-white transition hover:bg-[#263f35] disabled:cursor-not-allowed disabled:bg-[#95a397]"
            loading={isAsking}
            disabled={isAsking}
            icon={<Sparkles aria-hidden="true" className="h-4 w-4" />}
          >
            Generate answer
          </ActionButton>
          <p className="text-xs text-[#677064]">
            Top-k controls how many retrieved chunks are placed into the prompt.
          </p>
        </div>
      </form>

      {meta ? (
        <div className="border-t border-[#ece8dc] px-5 py-3 text-xs text-[#677064]">
          Answered in {meta.latencyMs} ms using {meta.embeddingModel} and{" "}
          {meta.generationModel}
        </div>
      ) : null}

      {answer ? (
        <div className="grid gap-0 border-t border-[#ece8dc] lg:grid-cols-[1fr_380px]">
          <article className="px-5 py-4">
            <h3 className="mb-3 text-sm font-semibold text-[#1d2721]">Answer</h3>
            <p className="whitespace-pre-wrap text-sm leading-7 text-[#25251f]">
              {answer}
            </p>
          </article>

          <aside className="border-t border-[#ece8dc] bg-[#fbfaf7] px-5 py-4 lg:border-l lg:border-t-0">
            <h3 className="mb-3 text-sm font-semibold text-[#1d2721]">
              Retrieved sources
            </h3>
            <div className="flex flex-col gap-3">
              {sources.map((source) => (
                <article
                  key={source.chunkId}
                  className="border border-[#e1dccf] bg-white px-3 py-3"
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-[#677064]">
                    <span className="font-semibold text-[#315243]">
                      [{source.sourceId}]
                    </span>
                    {source.cited ? (
                      <span className="bg-[#dce8df] px-2 py-0.5 text-[#315243]">
                        cited
                      </span>
                    ) : null}
                    <span>{source.documentTitle}</span>
                    <span>chunk {source.chunkIndex + 1}</span>
                    <span>{formatPercent(source.similarity)}</span>
                  </div>
                  <p className="line-clamp-5 text-sm leading-6 text-[#25251f]">
                    {source.content}
                  </p>
                </article>
              ))}
            </div>
          </aside>
        </div>
      ) : null}
    </section>
  );
}
