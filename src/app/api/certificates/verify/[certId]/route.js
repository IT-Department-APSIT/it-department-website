import { NextResponse } from 'next/server';
import { getPublicVerificationData } from '@/lib/certificates/verifyLookup';

export async function GET(_request, { params }) {
    try {
        const resolvedParams = await params;
        const result = await getPublicVerificationData(resolvedParams?.certId);

        if (!result) {
            return NextResponse.json(
                { valid: false, error: 'Certificate not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({
            valid: result.certificate.status === 'active',
            ...result,
        });
    } catch (err) {
        console.error('Certificate verification error:', err);
        return NextResponse.json(
            { error: 'Unable to verify certificate' },
            { status: 500 }
        );
    }
}
