ALTER TABLE `users` ADD `afhubOperatorLinkedAt` timestamp;--> statement-breakpoint
ALTER TABLE `users` ADD `afhubOperatorLinkedBy` varchar(64);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_afhubOperatorId_unique` UNIQUE(`afhubOperatorId`);