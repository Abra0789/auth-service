import type { NextFunction, Response } from 'express';
import createHttpError from 'http-errors';
import { UserService } from '../services/UserService.js';
import type { RegisterUserRequest } from '../types/index.js';
import { registerSchema } from '../validators/register.js';
import { sign, type JwtPayload } from 'jsonwebtoken';
import { join } from 'path/win32';
import { readFileSync } from 'fs';
import { Config } from '../config/index.js';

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

        let privateKey: Buffer;

        try {
            privateKey = readFileSync(
                join(import.meta.dirname, '../../certs/private.pem'),
            );
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
        } catch (errr) {
            const error = createHttpError(
                '500',
                'Error while reading private key file',
            );
            next(error);
            return;
        }
        const payload: JwtPayload = {
            sub: String(user.id),
            role: user.role,
        };

        const accessToken: string = sign(payload, privateKey, {
            algorithm: 'RS256',
            expiresIn: '1h',
            issuer: 'auth-service',
        });

        const refreshToken: string = sign(
            payload,
            Config.JWT_REFRESH_TOKEN_SECRET_KEY,
            {
                expiresIn: '1y',
                issuer: 'auth-service',
            },
        );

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
            maxAge: 1000 * 60 * 60 * 24 * 365, // 1 year
        });

        return res.status(201).json({
            message: 'User registered successfully.',
        });
    }
}
