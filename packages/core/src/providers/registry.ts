import type { ProviderAdapter } from "../domain/types.js";

export class ProviderRegistry {
  private readonly providers = new Map<string, ProviderAdapter>();

  register(provider: ProviderAdapter): void {
    if (this.providers.has(provider.id)) {
      throw new Error(`Duplicate provider id: ${provider.id}`);
    }
    this.providers.set(provider.id, provider);
  }

  get(id: string): ProviderAdapter {
    const provider = this.providers.get(id);
    if (!provider) {
      throw new Error(`Provider is not registered: ${id}`);
    }
    return provider;
  }

  list(): ProviderAdapter[] {
    return [...this.providers.values()];
  }
}

