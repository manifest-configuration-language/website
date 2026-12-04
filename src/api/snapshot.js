import {
  maximumRequestBytes,
  maximumSnapshotBytes,
  serializeSharedProjectDTO,
} from "../shared/sharedProjectDto.js";

export { maximumRequestBytes, maximumSnapshotBytes, serializeSharedProjectDTO };

export function validateSnapshot(value) {
  const result = serializeSharedProjectDTO(value);
  return {
    snapshot: result.snapshot,
    serialized: Buffer.from(result.serialized, "utf8"),
    contentBytes: result.contentBytes,
  };
}
