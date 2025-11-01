import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Video } from '../../domain/entities/video.entity';
import { IVideoRepository } from '../../domain/repositories/video.repository';

@Injectable()
export class TypeOrmVideoRepository implements IVideoRepository {
  private readonly logger = new Logger(TypeOrmVideoRepository.name);

  constructor(
    @InjectRepository(Video)
    private readonly repo: Repository<Video>,
  ) {}

  async create(
    dto: Partial<Video> & { originalFilename: string; fileSizeBytes: string },
  ): Promise<Video> {
    const entity = this.repo.create(dto as Video);
    return this.repo.save(entity);
  }

  async findById(id: number): Promise<Video | null> {
    return this.repo.findOne({ where: { id } });
  }

  async findAll(): Promise<Video[]> {
    return this.repo.find({ order: { createdAt: 'DESC' } });
  }

  async update(id: number, update: Partial<Video>): Promise<void> {
    await this.repo.update(id, update);
  }

  async delete(id: number): Promise<void> {
    await this.repo.delete(id);
  }
}
