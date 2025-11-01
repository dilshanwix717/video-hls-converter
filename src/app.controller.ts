// src/app.controller.ts
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller() // root path controller; no path means '/'
export class AppController {
  constructor(private readonly appService: AppService) {} // DI: Nest injects AppService

  @Get() // handles GET /
  getHello(): string {
    return this.appService.getHello();
  }
}
