import type { OllamaTagResponseItem } from "../types/ollama";

export class Model {
  public name: string;
  public sizeBytes: number;
  public parameterSize: string;
  public quantization: string;
  public modifiedAt: string;
  public digest: string;
  public family: string;

  constructor(
    name: string,
    sizeBytes: number,
    parameterSize: string,
    quantization: string,
    modifiedAt: string,
    digest = "",
    family = ""
  ) {
    this.name = name;
    this.sizeBytes = sizeBytes;
    this.parameterSize = parameterSize;
    this.quantization = quantization;
    this.modifiedAt = modifiedAt;
    this.digest = digest;
    this.family = family;
  }

  static fromApiResponse(raw: OllamaTagResponseItem): Model {
    return new Model(
      raw.name,
      raw.size,
      raw.details.parameter_size || "",
      raw.details.quantization_level || "",
      raw.modified_at,
      raw.digest || "",
      raw.details.family || ""
    );
  }

  get sizeFormatted(): string {
    const mb = this.sizeBytes / (1024 * 1024);
    if (mb >= 1024) {
      return `${(mb / 1024).toFixed(1)} GB`;
    }
    return `${mb.toFixed(0)} MB`;
  }
}
