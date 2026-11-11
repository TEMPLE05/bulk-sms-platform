import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AppConfig } from '../config/config';
import { AuthController } from './auth.controller';
import { AuthGuard, VerifiedEmailGuard } from './auth.guard';
import { AuthService } from './auth.service';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({ secret: config.env.JWT_SECRET }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, VerifiedEmailGuard],
  exports: [AuthGuard, VerifiedEmailGuard, JwtModule],
})
export class AuthModule {}
