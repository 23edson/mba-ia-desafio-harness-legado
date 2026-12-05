import type { HealthRepository } from '../repositories/health-repository'

export class HealthService {
  constructor(private repo: HealthRepository) {}

  async check() {
    await this.repo.ping()
  }
}
