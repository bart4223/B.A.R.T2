// The console window: messages go here, and commands can be typed
import { HELP, parse } from "../core/console.ts";
import type { Command } from "../core/commands.ts";

export function consoleView(panel: HTMLElement, output: HTMLElement, input: HTMLInputElement, run: (command: Command) => string | null) {
  const history: string[] = [];
  let at = 0;

  function log(text: string): void {
    const line = document.createElement("div");
    line.textContent = text;
    output.append(line);
    while (output.childElementCount > 200) output.firstElementChild!.remove();
    output.scrollTop = output.scrollHeight;
  }

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && input.value.trim()) {
      const line = input.value.trim();
      input.value = "";
      at = history.push(line);
      log(`> ${line}`);
      const command = parse(line);
      if (typeof command === "string") log(command);
      else if (command.do === "help") HELP.forEach(log);
      else if (command.do === "clear") output.replaceChildren();
      else {
        const answer = run(command);
        if (answer) log(answer);
      }
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      at = Math.max(0, Math.min(history.length, at + (event.key === "ArrowUp" ? -1 : 1)));
      input.value = history[at] ?? "";
    } else if (event.key === "Escape") input.blur();
  });

  log('Type "help" for the commands.');
  return {
    log,
    open(text = ""): void {
      panel.hidden = false;
      input.value = text;
      input.focus();
      output.scrollTop = output.scrollHeight;
    },
  };
}
