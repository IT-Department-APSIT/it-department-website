import VerifyCertificateClient from '@/components/certificates/VerifyCertificateClient';
import { getPublicVerificationData } from '@/lib/certificates/verifyLookup';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
    const resolved = await params;
    const certId = decodeURIComponent(resolved?.certId || '');
    return {
        title: `Verify Certificate ${certId} | IT Department, APSIT`,
        description: 'Official certificate verification portal for the Department of Information Technology, APSIT.',
    };
}

export default async function VerifyCertificatePage({ params }) {
    const resolved = await params;
    const certId = decodeURIComponent(resolved?.certId || '');
    const data = await getPublicVerificationData(certId);

    return <VerifyCertificateClient data={data} requestedCode={certId} />;
}
