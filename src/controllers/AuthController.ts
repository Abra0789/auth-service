import type { NextFunction, Response } from 'express';
import createHttpError from 'http-errors';
import { UserService } from '../services/UserService.js';
import type { RegisterUserRequest } from '../types/index.js';
import { registerSchema } from '../validators/register.js';
import { sign, type JwtPayload } from 'jsonwebtoken';

export class AuthController {
    constructor(private userService: UserService) {}

    async register(
        req: RegisterUserRequest,
        res: Response,
        next: NextFunction,
    ) {
        const validationResult = registerSchema.safeParse(req.body);

        if (!validationResult.success) {
            const errors = validationResult.error.issues.map((issue) => ({
                field: issue.path.join('.'),
                message: issue.message,
            }));

            return next(
                createHttpError(400, 'Validation failed', {
                    errors,
                }),
            );
        }

        const { firstName, lastName, email, password } = validationResult.data;

        const user = await this.userService.create({
            firstName,
            lastName,
            email,
            password,
        });

        const privateKey = 'privateKey';
        const payload: JwtPayload = {
            sub: String(user.id),
        };

         
        const accessToken: string = sign(payload, privateKey, {
            expiresIn: '1h',
            issuer: 'auth-service',
        });

         
        const refreshToken: string = sign(payload, privateKey, {
            expiresIn: '7d',
            issuer: 'auth-service',
        });

        res.cookie('accessToken', accessToken, {
            domain: 'localhost',
            sameSite: 'strict',
            httpOnly: true,
            maxAge: 1000 * 60 * 60, // 1 hour
        });
        res.cookie('refreshToken', refreshToken, {
            domain: 'localhost',
            sameSite: 'strict',
            httpOnly: true,
            maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
        });

        return res.status(201).json({
            message: 'User registered successfully.',
        });
    }
}
