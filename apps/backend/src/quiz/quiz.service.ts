import { BadRequestException, Injectable, NotFoundException, } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class QuizService {
    constructor(private readonly prisma: PrismaService) {}

    test
    
}
