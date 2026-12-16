package englishcenter.common.pagination;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

/** Bind with @Valid @ModelAttribute. Only the Spring Data boundary is zero-based. */
public record PageQuery(
        @Min(value = 1, message = "Số trang phải từ 1 trở lên.") Integer page,
        @Min(value = 1, message = "Kích thước trang phải từ 1 trở lên.")
        @Max(value = 100, message = "Mỗi trang có tối đa 100 phần tử.") Integer pageSize) {

    public PageQuery {
        if (page == null) page = 1;
        if (pageSize == null) pageSize = 20;
    }

    public PageRequest toPageRequest(Sort sort) {
        return PageRequest.of(page - 1, pageSize, sort);
    }
}
