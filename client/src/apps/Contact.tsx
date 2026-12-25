import { useState } from "react";
import { profile } from "@/data/portfolio";
import { trpc } from "@/lib/trpc";

const empty = { name: "", email: "", subject: "", message: "" };

export default function Contact() {
  const [form, setForm] = useState(empty);
  const contact = trpc.contact.send.useMutation({
    onSuccess: () => setForm(empty),
  });
  const bind = (key: keyof typeof empty) => ({
    name: key,
    required: true,
    value: form[key],
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
      if (contact.isSuccess) contact.reset();
      setForm({ ...form, [key]: event.target.value });
    },
  });
  const mailto = `mailto:${profile.email}?subject=${encodeURIComponent(form.subject)}&body=${encodeURIComponent(form.message)}`;

  return (
    <form
      className="page form"
      onSubmit={event => {
        event.preventDefault();
        contact.mutate(form);
      }}
    >
      <h2>Write to Bharani</h2>
      <p>
        Your address is used only to reply. Prefer your own mail app? Use{" "}
        <a href={`mailto:${profile.email}`}>{profile.email}</a>.
      </p>
      <div className="form-pair">
        <label>
          Name
          <input {...bind("name")} maxLength={80} autoComplete="name" />
        </label>
        <label>
          Email
          <input
            {...bind("email")}
            type="email"
            maxLength={254}
            autoComplete="email"
          />
        </label>
      </div>
      <label>
        Subject
        <input {...bind("subject")} minLength={3} maxLength={140} />
      </label>
      <label>
        Message
        <textarea
          {...bind("message")}
          minLength={10}
          maxLength={5000}
          rows={7}
        />
      </label>
      {contact.isError && (
        <p className="alert" role="alert">
          {contact.error.data?.code === "TOO_MANY_REQUESTS"
            ? "Too many messages from this address. Wait 15 minutes, or "
            : "The message could not be sent from here. You can "}
          <a href={mailto}>send it from your mail app</a>.
        </p>
      )}
      {contact.isSuccess && (
        <p className="alert good" role="status">
          Message sent. Bharani will reply to your email.
        </p>
      )}
      <button className="button primary" disabled={contact.isPending}>
        {contact.isPending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
