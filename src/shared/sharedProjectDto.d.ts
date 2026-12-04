export type SharedProjectFileDTO =
  | { encoding: "utf8"; content: string }
  | { encoding: "binary"; content: string };

export type SharedProjectDTO = {
  version: 1;
  source: string;
  files: Record<string, SharedProjectFileDTO>;
  activePath?: string;
};

export declare const maximumSnapshotBytes: number;
export declare const maximumRequestBytes: number;

export declare function validateSharedProjectDTO(value: unknown): {
  snapshot: SharedProjectDTO;
  contentBytes: number;
};

export declare function serializeSharedProjectDTO(value: unknown): {
  snapshot: SharedProjectDTO;
  contentBytes: number;
  serialized: string;
  requestBytes: number;
};
