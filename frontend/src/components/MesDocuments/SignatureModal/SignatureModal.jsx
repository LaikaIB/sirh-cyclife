import axios from 'axios';
import { useState } from 'react';

import { messageErreur } from '../../../utils/format';

import './SignatureModal.scss';

// Signature électronique par code à usage unique (SMS) : pas de tracé à la souris
const SignatureModal = ({ document, onClose, onSigned }) => {
  const [approuve, setApprouve] = useState(false);
  const [codeEnvoye, setCodeEnvoye] = useState(false);
  const [codeDemo, setCodeDemo] = useState('');
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState('');

  const demanderCode = () => {
    setErreur('');
    axios
      .post(`/api/documents/${document.id}/code`)
      .then((response) => {
        setCodeEnvoye(true);
        setCodeDemo(response.data.code_demo || '');
      })
      .catch((err) => setErreur(messageErreur(err)));
  };

  const signer = (e) => {
    e.preventDefault();
    setErreur('');
    axios
      .post(`/api/documents/${document.id}/signer`, { code, approuve })
      .then((response) => onSigned(response.data.statut))
      .catch((err) => setErreur(messageErreur(err)));
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="signature-titre">
      <div className="modal">
        <div className="modal-head">
          <h2 id="signature-titre">Signature électronique</h2>
          <button type="button" className="close" onClick={onClose} aria-label="Fermer">
            ×
          </button>
        </div>
        <p>Vous signez « {document.nom} ».</p>
        {document.mention && (
          <p className="message">
            <b>Mention signée :</b> {document.mention}
          </p>
        )}
        <label className="check">
          <input type="checkbox" checked={approuve} onChange={(e) => setApprouve(e.target.checked)} /> J’ai lu
          le document et je l’approuve.
        </label>
        {!codeEnvoye ? (
          <button type="button" className="btn btn--primary" disabled={!approuve} onClick={demanderCode}>
            Recevoir mon code de signature par SMS
          </button>
        ) : (
          <form className="code" onSubmit={signer}>
            <p className="message message--success">
              Code envoyé par SMS.{codeDemo && ` Développement : le code est ${codeDemo}.`}
            </p>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="Code à 6 chiffres"
              aria-label="Code de signature"
              required
            />
            <button type="submit" className="btn btn--action" disabled={!approuve}>
              Signer
            </button>
          </form>
        )}
        {erreur && <p className="message message--error">{erreur}</p>}
        <p className="hint">
          Signature électronique avancée via un prestataire certifié eIDAS : horodatage et fichier de preuve
          archivés.
        </p>
      </div>
    </div>
  );
};

export default SignatureModal;
