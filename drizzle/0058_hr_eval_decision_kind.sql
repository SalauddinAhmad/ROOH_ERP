ALTER TABLE "hr_evaluations" DROP CONSTRAINT "hr_evals_decision_ck";--> statement-breakpoint
ALTER TABLE "hr_evaluations" ADD CONSTRAINT "hr_evals_decision_ck" CHECK (("hr_evaluations"."kind" <> 'admin-hr' or ("hr_evaluations"."approval" = 'Pending') = ("hr_evaluations"."decided_by" is null))
        and ("hr_evaluations"."decided_by" is null or (upper("hr_evaluations"."decided_by") <> upper("hr_evaluations"."by_id")
          and upper("hr_evaluations"."decided_by") <> upper("hr_evaluations"."target_id"))));