-- AlterTable
ALTER TABLE `fin_business_contacts` ADD COLUMN `category` VARCHAR(14) NULL,
    ADD COLUMN `creditLimit` DOUBLE NULL;

-- CreateTable
CREATE TABLE `fin_business_contact_reminders` (
    `id` VARCHAR(191) NOT NULL,
    `businessId` VARCHAR(191) NOT NULL,
    `contactId` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(12) NOT NULL,
    `sentAt` DATETIME(3) NOT NULL,
    `note` VARCHAR(300) NULL,
    `nextActionAt` DATETIME(3) NULL,
    `amountDue` DOUBLE NOT NULL,
    `actorId` VARCHAR(191) NULL,
    `notifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `fin_business_contact_reminders_businessId_nextActionAt_idx`(`businessId`, `nextActionAt`),
    INDEX `fin_business_contact_reminders_contactId_idx`(`contactId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `fin_business_contact_reminders` ADD CONSTRAINT `fin_business_contact_reminders_businessId_fkey` FOREIGN KEY (`businessId`) REFERENCES `fin_businesses`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fin_business_contact_reminders` ADD CONSTRAINT `fin_business_contact_reminders_contactId_fkey` FOREIGN KEY (`contactId`) REFERENCES `fin_business_contacts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- CheckConstraints
ALTER TABLE `fin_business_contacts` ADD CONSTRAINT `fin_business_contacts_credit_check` CHECK ((`creditLimit` IS NULL OR `creditLimit` >= 0) AND (`category` IS NULL OR `category` IN ('particulier', 'professionnel', 'revendeur', 'administration', 'autre')));
ALTER TABLE `fin_business_contact_reminders` ADD CONSTRAINT `fin_business_contact_reminders_check` CHECK (`channel` IN ('email', 'telephone', 'sms', 'courrier', 'visite', 'autre') AND `amountDue` >= 0);
