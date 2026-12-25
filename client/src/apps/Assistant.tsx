import { useEffect, useRef, useState } from "react";
import { SendHorizontal } from "lucide-react";
import {
  ASSISTANT_USER_MESSAGE_MAX_LENGTH,
  type AssistantSource,
} from "@shared/assistant";
import { validateAssistantQuestion } from "@/lib/assistantInput";
import { trpc } from "@/lib/trpc";
import { Markdown } from "@/lib/markdown";

type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: AssistantSource[];
  local?: boolean;
};

const suggestions = [
  "Which projects use Rust?",
  "What is Kernel-One?",
  "What are the newest repositories?",
  "How can I contact Bharani?",
];

export default function Assistant() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const add = (message: Message) =>
    setMessages(current => [...current, message]);
  const chat = trpc.assistant.chat.useMutation({
    onSuccess: ({ answer, sources }) =>
      add({ role: "assistant", content: answer, sources }),
    onError: () =>
      add({
        role: "assistant",
        local: true,
        content:
          "The assistant server did not respond. Try again shortly, or use `projects` and `about` in the terminal, which work offline.",
      }),
  });

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, chat.isPending]);

  const send = (text: string) => {
    const question = validateAssistantQuestion(text);
    if (!question.valid) {
      if (question.content) {
        add({ role: "assistant", local: true, content: question.message });
      }
      return;
    }
    const next: Message[] = [
      ...messages,
      { role: "user", content: question.content },
    ];
    setMessages(next);
    setDraft("");
    chat.mutate({
      messages: next
        .filter(message => !message.local)
        .slice(-8)
        .map(({ role, content }) => ({ role, content })),
    });
  };

  return (
    <div className="chat">
      <div className="chat-log" role="log" aria-label="Conversation">
        {!messages.length && (
          <div className="chat-empty">
            <h2>Ask about Bharani's work</h2>
            <p>
              Answers use this portfolio and public GitHub data, and cite their
              sources.
            </p>
            {suggestions.map(text => (
              <button key={text} className="button" onClick={() => send(text)}>
                {text}
              </button>
            ))}
          </div>
        )}
        {messages.map((message, index) => (
          <article key={index} data-role={message.role}>
            <Markdown text={message.content} />
            {message.sources && message.sources.length > 0 && (
              <ol className="sources">
                {message.sources.map((source, at) => (
                  <li key={source.url}>
                    <a href={source.url} target="_blank" rel="noreferrer">
                      [S{at + 1}] {source.title}
                    </a>{" "}
                    <small>{source.domain}</small>
                  </li>
                ))}
              </ol>
            )}
          </article>
        ))}
        {chat.isPending && <p className="note">Looking it up…</p>}
        <div ref={end} />
      </div>
      <form
        className="chat-form"
        onSubmit={event => {
          event.preventDefault();
          if (!chat.isPending) send(draft);
        }}
      >
        <textarea
          aria-label="Your question"
          placeholder="Ask a question"
          rows={1}
          maxLength={ASSISTANT_USER_MESSAGE_MAX_LENGTH}
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button
          className="button primary"
          aria-label="Send"
          disabled={chat.isPending || !draft.trim()}
        >
          <SendHorizontal size={16} />
        </button>
      </form>
    </div>
  );
}
