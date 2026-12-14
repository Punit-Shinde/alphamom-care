import { useState } from 'react';
import { apiRequest } from '../../../api/client';

export function useFamilyInvite(loadAll: () => Promise<void>) {
  // Family invite form modal
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [famMobile, setFamMobile] = useState('');
  const [famName, setFamName] = useState('');
  const [famRel, setFamRel] = useState('Husband');
  const [famConsent, setFamConsent] = useState(false);
  const [famShareNames, setFamShareNames] = useState(false);
  const [inviteResult, setInviteResult] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<any | null>(null);

  const inviteFamily = async () => {
    setInviteError(null);
    setInviteResult(null);
    try {
      const res = await apiRequest<{ inviteCode: string; familyMobileMasked: string }>('/family/invite', {
        method: 'POST',
        body: {
          familyMobile: famMobile,
          familyName: famName,
          relationship: famRel,
          patientPermissionGranted: famConsent,
          permissions: {
            missedMedicineAlerts: true,
            unconfirmedDoseAlerts: true,
            shareMedicineNames: famShareNames,
          },
        },
      });
      setInviteResult(`Invitation sent to ${res.familyMobileMasked}. Share invite code: ${res.inviteCode}`);
      setFamMobile('');
      setFamName('');
      setFamConsent(false);
      setInviteModalOpen(false);
      await loadAll();
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : 'Failed to invite');
    }
  };

  return {
    inviteModalOpen,
    setInviteModalOpen,
    inviteError,
    setInviteError,
    famMobile,
    setFamMobile,
    famName,
    setFamName,
    famRel,
    setFamRel,
    famConsent,
    setFamConsent,
    famShareNames,
    setFamShareNames,
    inviteResult,
    revokeTarget,
    setRevokeTarget,
    inviteFamily,
  };
}

export type FamilyInviteController = ReturnType<typeof useFamilyInvite>;
