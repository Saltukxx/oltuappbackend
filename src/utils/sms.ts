/**
 * SMS Service Utilities
 */

export interface SMSProvider {
    sendSMS(phone: string, message: string): Promise<void>;
}

class MockSMSProvider implements SMSProvider {
    async sendSMS(phone: string, message: string): Promise<void> {
        console.log(`📱 [MOCK SMS] To: ${phone}`);
        console.log(`📱 [MOCK SMS] Message: ${message}`);

        // Simulate network delay
        await new Promise(resolve => setTimeout(resolve, 100));
    }
}

// TODO: Implement real SMS providers
class NetgsmProvider implements SMSProvider {
    private apiKey: string;
    private apiSecret: string;
    private from: string;

    constructor(apiKey: string, apiSecret: string, from: string) {
        this.apiKey = apiKey;
        this.apiSecret = apiSecret;
        this.from = from;
    }

    async sendSMS(phone: string, message: string): Promise<void> {
        // TODO: Implement Netgsm API integration
        throw new Error('Netgsm provider not yet implemented');
    }
}

class TwilioProvider implements SMSProvider {
    private accountSid: string;
    private authToken: string;
    private from: string;

    constructor(accountSid: string, authToken: string, from: string) {
        this.accountSid = accountSid;
        this.authToken = authToken;
        this.from = from;
    }

    async sendSMS(phone: string, message: string): Promise<void> {
        // TODO: Implement Twilio API integration
        throw new Error('Twilio provider not yet implemented');
    }
}

/**
 * Get the configured SMS provider
 */
export function getSMSProvider(): SMSProvider {
    const provider = process.env.SMS_PROVIDER || 'mock';

    switch (provider.toLowerCase()) {
        case 'mock':
            return new MockSMSProvider();

        case 'netgsm':
            if (!process.env.SMS_API_KEY || !process.env.SMS_API_SECRET) {
                throw new Error('Netgsm credentials not configured');
            }
            return new NetgsmProvider(
                process.env.SMS_API_KEY,
                process.env.SMS_API_SECRET,
                process.env.SMS_FROM || 'OLTU BLD'
            );

        case 'twilio':
            if (!process.env.SMS_API_KEY || !process.env.SMS_API_SECRET) {
                throw new Error('Twilio credentials not configured');
            }
            return new TwilioProvider(
                process.env.SMS_API_KEY,
                process.env.SMS_API_SECRET,
                process.env.SMS_FROM || '+1234567890'
            );

        default:
            console.warn(`Unknown SMS provider: ${provider}, using mock`);
            return new MockSMSProvider();
    }
}

/**
 * Send verification code via SMS
 */
export async function sendVerificationCode(
    phone: string,
    code: string
): Promise<void> {
    const provider = getSMSProvider();
    const message = `Oltu Belediyesi doğrulama kodunuz: ${code}\n\nBu kodu kimseyle paylaşmayın.`;

    try {
        await provider.sendSMS(phone, message);
    } catch (error) {
        console.error('Failed to send SMS:', error);
        throw new Error('SMS gönderilemedi. Lütfen daha sonra tekrar deneyin.');
    }
}
