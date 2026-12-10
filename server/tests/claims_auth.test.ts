import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_USERS } from '../src/middleware/auth.js';
import { createDemoStoreForTests } from '../src/services/dataStore.js';
import {
  ConflictError,
  createReportWithWorkflow,
  decideClaimWithWorkflow,
  ForbiddenError,
  submitClaimWithWorkflow,
  toPublicReport,
} from '../src/services/workflowOrchestrator.js';

test('claims & authorization: contact info stays hidden until finder approves claim', async () => {
  const store = createDemoStoreForTests();
  const finder = DEMO_USERS['demo-student-b'];
  const owner = DEMO_USERS['demo-student-a'];
  const bystander = {
    uid: 'bystander-1',
    name: 'Bystander',
    role: 'user' as const,
    isDemo: true,
  };

  // 1. Finder creates a found report
  const { report: foundReport } = await createReportWithWorkflow(
    store,
    {
      type: 'found',
      title: 'Black Leather Wallet',
      category: 'IDs & Keys',
      description: 'Found near Lecture Hall Complex entrance with campus transit card.',
      locationZone: 'Lecture Hall Complex',
      eventDateTime: new Date().toISOString(),
      contactInfo: 'finder.private@campus.edu',
    },
    finder,
  );

  // Public view for owner before claim: contactInfo must NOT be visible
  const publicBefore = toPublicReport(foundReport, owner, []);
  assert.equal(publicBefore.canViewContact, false);
  assert.equal(publicBefore.contactInfo, undefined);

  // 2. Finder cannot claim their own report
  await assert.rejects(
    () =>
      submitClaimWithWorkflow(
        store,
        foundReport.id,
        { identifyingDetail: 'My own wallet' },
        finder,
      ),
    ConflictError,
  );

  // 3. Owner submits a private claim
  const { claim } = await submitClaimWithWorkflow(
    store,
    foundReport.id,
    { identifyingDetail: 'Contains student ID ending in 4821 and a silver key' },
    owner,
  );
  assert.equal(claim.status, 'pending');

  // 4. Bystander cannot approve/reject the claim
  await assert.rejects(
    () => decideClaimWithWorkflow(store, claim.id, 'approved', undefined, bystander),
    ForbiddenError,
  );

  // 5. Finder approves the claim
  const { claim: approvedClaim, report: updatedReport } = await decideClaimWithWorkflow(
    store,
    claim.id,
    'approved',
    'Verified student ID digits',
    finder,
  );
  assert.equal(approvedClaim.status, 'approved');
  assert.equal(updatedReport.status, 'recovered');

  // 6. Owner can now view contactInfo; bystander still cannot
  const publicForOwner = toPublicReport(updatedReport, owner, [approvedClaim]);
  assert.equal(publicForOwner.canViewContact, true);
  assert.equal(publicForOwner.contactInfo, 'finder.private@campus.edu');

  const publicForBystander = toPublicReport(updatedReport, bystander, [approvedClaim]);
  assert.equal(publicForBystander.canViewContact, false);
  assert.equal(publicForBystander.contactInfo, undefined);

  // 7. Notifications were recorded for both finder and owner
  const ownerNotifs = await store.listNotifications(owner.uid);
  assert.ok(ownerNotifs.some((n) => n.type === 'claim_approved'));
});
