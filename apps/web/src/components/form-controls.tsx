"use client";

import { Button, type ButtonVariant } from "@triply/ui";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useFormStatus } from "react-dom";

/**
 * Botão de envio que avisa enquanto o servidor responde.
 * Com name e value, vários botões no mesmo formulário: só o clicado mostra o aviso.
 * Não usa `disabled`: botão desabilitado perde o foco, e quem usa teclado ou leitor de tela
 * fica sem saber onde está. Enquanto envia, fica `aria-disabled` e ignora novos cliques.
 */
export function SubmitButton({
  children,
  pendingLabel = "Salvando…",
  variant = "primary",
  block = false,
  name,
  value,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  block?: boolean;
  name?: string;
  value?: string;
}) {
  const { pending, data } = useFormStatus();
  const mine = name === undefined || data?.get(name) === value;
  return (
    <Button
      type="submit"
      variant={variant}
      block={block}
      aria-disabled={pending || undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
      }}
      name={name}
      value={value}
      className={pending ? "cursor-progress opacity-60" : undefined}
    >
      {pending && mine ? pendingLabel : children}
    </Button>
  );
}

/**
 * Depois de cada resposta do servidor, leva o foco ao resultado: o aviso marcado com
 * `data-result` ou o primeiro campo com erro. O leitor de tela lê a mensagem, e o teclado
 * segue dali (WCAG 3.3.1 e 4.1.3). Devolve a ref do formulário ou da área que contém o aviso.
 */
export function useResultFocus<T extends HTMLElement>(state: unknown): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const target = ref.current?.querySelector<HTMLElement>('[data-result], [aria-invalid="true"]');
    if (!target) return;
    // Já focado (ex.: Enter no campo de e-mail): sai e volta para o leitor de tela anunciar de novo.
    if (document.activeElement === target) target.blur();
    target.focus();
  }, [state]);
  return ref;
}

/**
 * Número que muda a cada resposta do servidor. Vai como `key` do formulário: os campos nascem de novo com o
 * que foi enviado. Sem isso, no reset automático do React depois do envio, um <select> volta à opção da
 * primeira renderização (o React não atualiza a opção padrão de um select já montado), e a pessoa salvaria
 * outro dia ou outra moeda sem perceber.
 */
export function useAnswerKey(state: unknown): number {
  const [seen, setSeen] = useState(state);
  const [count, setCount] = useState(0);
  if (seen !== state) {
    setSeen(state);
    setCount(count + 1);
  }
  return count;
}

export function CopyButton({ text, label = "Copiar link" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      }}
    >
      <span aria-live="polite">{copied ? "Copiado" : label}</span>
    </Button>
  );
}
