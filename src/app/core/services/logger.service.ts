import { Injectable } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '@env/environment';

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  NONE = 4
}

/**
 * Centralized logging service with environment-based controls
 *
 * Usage:
 * ```typescript
 * constructor(private logger: LoggerService) {}
 *
 * this.logger.debug('Debug message', data);
 * this.logger.info('Info message', data);
 * this.logger.warn('Warning message', data);
 * this.logger.error('Error message', error);
 * ```
 */
@Injectable({
  providedIn: 'root'
})
export class LoggerService {
  private logLevel: LogLevel;

  constructor() {
    this.logLevel = environment.production ? LogLevel.WARN : LogLevel.DEBUG;
  }

  /**
   * Log a debug message (most verbose)
   * Only shown in development
   */
  debug(message: string, ...args: unknown[]): void {
    this.log(LogLevel.DEBUG, message, args);
  }

  info(message: string, ...args: unknown[]): void {
    this.log(LogLevel.INFO, message, args);
  }

  warn(message: string, ...args: unknown[]): void {
    this.log(LogLevel.WARN, message, args);
  }

  error(message: string, error?: unknown, ...args: unknown[]): void {
    if (error) {
      this.log(LogLevel.ERROR, message, [error, ...args]);
    } else {
      this.log(LogLevel.ERROR, message, args);
    }
  }

  private log(level: LogLevel, message: string, rawArgs: unknown[]): void {
    if (level < this.logLevel) {
      return;
    }

    const prefix = this.buildPrefix(level);
    const fullMessage = `${prefix}${message}`;
    const args = rawArgs.map(arg => this.redact(arg));

    switch (level) {
      case LogLevel.DEBUG:
        if (args.length > 0) {
          console.log(fullMessage, ...args);
        } else {
          console.log(fullMessage);
        }
        break;

      case LogLevel.INFO:
        if (args.length > 0) {
          console.info(fullMessage, ...args);
        } else {
          console.info(fullMessage);
        }
        break;

      case LogLevel.WARN:
        if (args.length > 0) {
          console.warn(fullMessage, ...args);
        } else {
          console.warn(fullMessage);
        }
        break;

      case LogLevel.ERROR:
        if (args.length > 0) {
          console.error(fullMessage, ...args);
        } else {
          console.error(fullMessage);
        }
        break;
    }
  }

  /**
   * An HTTP error carries the response body and the full request URL, which can hold
   * personal data. Only the status and the URL without its query string are logged.
   */
  private redact(arg: unknown): unknown {
    if (arg instanceof HttpErrorResponse) {
      return {
        status: arg.status,
        statusText: arg.statusText,
        url: arg.url?.split('?')[0] ?? null
      };
    }
    return arg;
  }

  private buildPrefix(level: LogLevel): string {
    return `[${new Date().toISOString()}] [${LogLevel[level]}] `;
  }

  /**
   * Create a scoped logger for a specific component/service
   *
   * Usage:
   * ```typescript
   * private logger = this.loggerService.createLogger('MyComponent');
   * this.logger.info('Message'); // Output: [INFO] [MyComponent] Message
   * ```
   */
  createLogger(scope: string): ScopedLogger {
    return new ScopedLogger(this, scope);
  }
}

/**
 * Scoped logger that prefixes all messages with a scope name
 */
export class ScopedLogger {
  constructor(
    private logger: LoggerService,
    private scope: string
  ) {}

  debug(message: string, ...args: unknown[]): void {
    this.logger.debug(`[${this.scope}] ${message}`, ...args);
  }

  info(message: string, ...args: unknown[]): void {
    this.logger.info(`[${this.scope}] ${message}`, ...args);
  }

  warn(message: string, ...args: unknown[]): void {
    this.logger.warn(`[${this.scope}] ${message}`, ...args);
  }

  error(message: string, error?: unknown, ...args: unknown[]): void {
    this.logger.error(`[${this.scope}] ${message}`, error, ...args);
  }
}
