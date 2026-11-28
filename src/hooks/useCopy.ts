import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/clipboard";
import { notifications } from "@/utils/notifications";

const COPIED_FOR_MS = 1500;

/**
 * Copies text to the clipboard and reports for a moment that it did. When the browser
 * refuses, it says so and shows the text, so it can still be copied by hand.
 */
export const useCopy = () => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Resolves to whether the text is now in the clipboard */
  const copy = async (text: string) => {
    if (!(await copyText(text))) {
      notifications.error.copyFailed(text);
      return false;
    }

    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_FOR_MS);
    return true;
  };

  return { copied, copy };
};
