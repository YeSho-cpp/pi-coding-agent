import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from "@codemirror/autocomplete";
import type { RpcCommandDescriptor } from "@frostime/pi-rpc";

export type CommandBadgeKind = "skill" | "prompt" | "extension" | "builtin";

export interface ActiveSlashCommand {
  name: string;
  displayName: string;
  source: RpcCommandDescriptor["source"];
  kind: CommandBadgeKind;
  description?: string;
}

export function commandBadgeKind(command: Pick<RpcCommandDescriptor, "name" | "source">): CommandBadgeKind {
  if (command.source === "skill" || command.name.startsWith("skill:")) return "skill";
  if (command.source === "prompt") return "prompt";
  if (command.source === "extension") return "extension";
  return "builtin";
}

export function commandBadgeLabel(kind: CommandBadgeKind): string {
  switch (kind) {
    case "skill":
      return "SKILL";
    case "prompt":
      return "PROMPT";
    case "extension":
      return "EXT";
    default:
      return "CMD";
  }
}

function commandDisplayName(name: string, kind: CommandBadgeKind): string {
  if (kind === "skill" && name.startsWith("skill:")) return name.slice("skill:".length);
  return name;
}

function cleanDescription(value: string | undefined): string | undefined {
  const normalized = value?.replace(/\s+/g, " ").trim();
  return normalized || undefined;
}

export function parseActiveSlashCommand(
  text: string,
  commands: readonly RpcCommandDescriptor[],
): ActiveSlashCommand | null {
  const match = text.match(/^\s*\/([\w:#.-]+)(?:\s|$)/);
  if (!match?.[1]) return null;
  const name = match[1];
  const found = commands.find((item) => item.name === name);
  if (!found) return null;
  const kind = commandBadgeKind(found);
  const description = cleanDescription(found.description);
  return {
    name: found.name,
    displayName: commandDisplayName(found.name, kind),
    source: found.source,
    kind,
    ...(description ? { description } : {}),
  };
}

export function stripLeadingSlashCommand(text: string): string {
  return text.replace(/^\s*\/[\w:#.-]+[ \t]?/, "");
}

export function commandCompletion(commands: readonly RpcCommandDescriptor[]): CompletionSource {
  let previousOptions = new Map<string, Completion>();

  return (context: CompletionContext): CompletionResult | null => {
    const match = context.matchBefore(/\/[\w:#.-]*/);
    if (!match) return null;
    const line = context.state.doc.lineAt(match.from);
    if (line.text.slice(0, match.from - line.from).trim().length > 0) return null;

    const nextOptions = new Map<string, Completion>();
    const options = commands.map((command) => {
      const kind = commandBadgeKind(command);
      const description = cleanDescription(command.description);
      const key = JSON.stringify([command.name, command.source, description ?? ""]);
      const option = previousOptions.get(key) ?? {
        label: `/${command.name}`,
        displayLabel: kind === "skill" ? `/${commandDisplayName(command.name, kind)}` : `/${command.name}`,
        ...(description ? { detail: description } : {}),
        type: `cmd-${kind}`,
        apply: `/${command.name} `,
      };
      nextOptions.set(key, option);
      return option;
    });
    previousOptions = nextOptions;
    return { from: match.from, options, validFor: /^\/[\w:#.-]*$/ };
  };
}
