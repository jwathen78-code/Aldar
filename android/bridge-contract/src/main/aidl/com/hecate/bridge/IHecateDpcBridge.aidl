// Signature-protected IPC contract between the AI Launcher (:launcher)
// and the Independent Local DPC (:dpc).
//
// Security invariant: The launcher and AI agents may inspect sanitized status
// and submit policy PROPOSALS, but can NEVER directly modify enforced policies.
// Every proposal requires explicit OWNER authorization inside :dpc.
package com.hecate.bridge;

interface IHecateDpcBridge {
    /** Returns JSON summary of current management authority, Knox status, and enforced policies. */
    String getSanitizedStatusJson();

    /** Submits an AI-originated policy proposal into the OWNER approval queue. Returns proposal ID. */
    String submitPolicyProposal(
        in String providerId,
        in String policyKey,
        in String proposedValue,
        in String rationale
    );

    /** Queries the approval state ("PENDING", "APPROVED", "REJECTED") of a proposal ID. */
    String getProposalStatus(in String proposalId);
}
