const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function backfillBranchParents() {
  const mainBranches = await prisma.branch.findMany({
    where: { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] },
    select: { id: true }
  });
  const unassignedSubBranches = await prisma.branch.count({
    where: {
      parentBranchId: null,
      NOT: { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] }
    }
  });

  if (unassignedSubBranches === 0 || mainBranches.length === 0) return;
  if (mainBranches.length !== 1) {
    throw new Error('Cannot assign existing sub branches automatically because multiple MAIN branches exist.');
  }

  const result = await prisma.branch.updateMany({
    where: {
      parentBranchId: null,
      NOT: { OR: [{ isMainBranch: true }, { branchType: 'MAIN' }] }
    },
    data: { parentBranchId: mainBranches[0].id }
  });
  console.log(`Assigned ${result.count} existing sub branch(es) to the current MAIN branch.`);
}

backfillBranchParents()
  .catch((error) => {
    console.error('Failed to backfill branch parent relationships:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());