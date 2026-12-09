/** A section of the mobile home sheet the user can hide or move. */
export type HomeSectionId = 'disruptions' | 'favorites' | 'nearby' | 'network';

/** One section's place on the home sheet, as the user arranged it. */
export interface HomeSectionSetting {
    id: HomeSectionId;
    isHidden: boolean;
}
