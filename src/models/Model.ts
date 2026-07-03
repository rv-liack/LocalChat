import type { OllamaTagResponseItem } from "../types/ollama.d";

export class Model {
  public name: string;
  public sizeBytes: number;
  public parameterSize: string;
  public quantization: string;
  public modifiedAt: string;

  constructor(name: string, sizeBytes: number, parameterSize: string, quantization: string, modifiedAt: string) {
    this.name = name;
    this.sizeBytes = sizeBytes;
    this.parameterSize = parameterSize;
    this.quantization = quantization;
    this.modifiedAt = modifiedAt;
  }

  static fromApiResponse(raw: OllamaTagResponseItem): Model {
    return new Model(
      raw.name,
      raw.size,
      raw.details.parameter_size || "",
      raw.details.quantization_level || "",
      raw.modified_at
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
