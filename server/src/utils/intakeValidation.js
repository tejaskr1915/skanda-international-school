async function assertClassIntakeCapacity(tx, branchId, className, section = null) {
  if (!branchId || !className) return;
  const gradeCfg = await tx.branchGradeOrCourse.findFirst({
    where: { branchId, name: className }
  });
  if (!gradeCfg || !gradeCfg.seatCapacity || gradeCfg.seatCapacity <= 0) return;

  const maxPerSection = Number(gradeCfg.seatCapacity);
  const cleanSection = section ? String(section).trim() : '';

  if (cleanSection) {
    const enrolledInSection = await tx.studentProfile.count({
      where: { branchId, classOrCourse: className, section: cleanSection }
    });
    if (enrolledInSection >= maxPerSection) {
      const capErr = new Error(
        `Section ${cleanSection} of ${className} is full (${enrolledInSection}/${maxPerSection} seats). Please choose another section or increase Max Intake / Sec.`
      );
      capErr.statusCode = 400;
      throw capErr;
    }
    return;
  }

  const sectionsCount =
    Array.isArray(gradeCfg.sections) && gradeCfg.sections.length > 0 ? gradeCfg.sections.length : 1;
  const totalLimit = maxPerSection * sectionsCount;
  const enrolledCount = await tx.studentProfile.count({
    where: { branchId, classOrCourse: className }
  });
  if (enrolledCount >= totalLimit) {
    const capErr = new Error(
      `Intake capacity reached for ${className} (${enrolledCount}/${totalLimit} seats filled). Please increase Max Intake / Sec in Branch Configuration.`
    );
    capErr.statusCode = 400;
    throw capErr;
  }
}

module.exports = { assertClassIntakeCapacity };
