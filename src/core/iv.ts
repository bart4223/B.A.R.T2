// Reader for the subset of Open Inventor 2.1 ASCII that B.A.R.T uses

export interface IvNode {
  type: string;
  name?: string;
  fields: Record<string, (number | string)[]>;
  children: IvNode[];
}

const ARITY: Record<string, number> = {
  translation: 3, rotation: 4, rgb: 3, ambientColor: 3, diffuseColor: 3,
  width: 1, height: 1, depth: 1, radius: 1, bottomRadius: 1,
  string: 1, justification: 1, parts: 1, filename: 1,
  wrapS: 1, wrapT: 1, model: 1, blendColor: 3,
  plane: 4, on: 1, name: 1, size: 1, spacing: 1,
};

export function parseIv(source: string): IvNode {
  if (!source.startsWith("#Inventor")) throw new Error("Not an Inventor file");
  const tokens = source.replace(/#.*$/gm, "").match(/"[^"]*"|[{}\[\],]|[^\s{}\[\],"]+/g) ?? [];
  const defined = new Map<string, IvNode>();
  let pos = 0;

  const next = (): string => {
    if (pos >= tokens.length) throw new Error("Unexpected end of file");
    return tokens[pos++];
  };
  const startsNode = (): boolean => tokens[pos] === "DEF" || tokens[pos] === "USE" || tokens[pos + 1] === "{";
  const value = (token: string): number | string => {
    if (token.startsWith('"')) return token.slice(1, -1);
    const n = Number(token);
    return Number.isNaN(n) ? token : n;
  };

  function node(): IvNode {
    let token = next();
    if (token === "USE") {
      const name = next();
      const used = defined.get(name);
      if (!used) throw new Error(`USE of unknown node ${name}`);
      return used;
    }
    let name: string | undefined;
    if (token === "DEF") {
      name = next();
      token = next();
    }
    const result: IvNode = { type: token, name, fields: {}, children: [] };
    if (next() !== "{") throw new Error(`Expected { after ${token}`);
    while (tokens[pos] !== "}") {
      if (startsNode()) {
        result.children.push(node());
      } else {
        const field = next();
        const count = ARITY[field];
        if (count === undefined) throw new Error(`Unknown field ${field} in ${result.type}`);
        result.fields[field] = Array.from({ length: count }, () => value(next()));
      }
    }
    pos++;
    if (name) defined.set(name, result);
    return result;
  }

  const root: IvNode = { type: "Group", fields: {}, children: [] };
  while (pos < tokens.length) root.children.push(node());
  return root;
}
